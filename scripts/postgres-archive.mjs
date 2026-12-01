import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { link, lstat, mkdtemp, open, rmdir, unlink } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";

class ArchiveError extends Error {}

const composeFiles = process.env.COMPOSE_FILE === undefined ? ["-f", "compose.preprod.yaml"] : [];
const containerCommand = `
  target="$1"
  shift
  [ -z "$target" ] || [ "$target" != "$POSTGRES_DB" ]
  export PGHOST=/var/run/postgresql PGUSER="$POSTGRES_USER" PGDATABASE="$POSTGRES_DB"
  exec "$@"
`;

async function postgres(operation, args, { target = "", input, gzip = false, output = "ignore" } = {}) {
  const child = spawn("docker", [
    "compose", ...composeFiles, "exec", "-T", "db", "sh", "-ceu", containerCommand,
    "postgres-archive", target, ...args,
  ], { stdio: [input ? "pipe" : "ignore", output, "ignore"] });

  let report = "";
  if (child.stdout) {
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => { report += chunk; });
  }

  const completed = new Promise((resolveCommand, reject) => {
    child.once("error", reject);
    child.once("close", (code) => code === 0 ? resolveCommand() : reject());
  });
  const sent = input ? pipeline([
    input.createReadStream({ start: 0, autoClose: false }),
    ...(gzip ? [createGunzip()] : []),
    child.stdin,
  ]) : null;
  const results = await Promise.allSettled([completed, sent]);
  // PostgreSQL peut citer des données privées dans ses erreurs de restauration.
  if (results.some(({ status }) => status === "rejected")) {
    throw new ArchiveError(`Échec de ${operation}.`);
  }
  return report;
}

function verifyArchive(file, gzip = false) {
  // Relire les données de l’archive en générant le SQL, sans le jouer.
  return postgres("la vérification de l’archive PostgreSQL custom", [
    "pg_restore", "--format=custom", "--file=/dev/null",
  ], { input: file, gzip });
}

async function backup(archive) {
  const existing = await lstat(archive).catch((error) => { if (error.code !== "ENOENT") throw error; });
  if (existing) throw new ArchiveError("Le fichier de destination existe déjà.");
  const staging = await mkdtemp(join(dirname(archive), ".piste-dump-"));
  const temporary = join(staging, "archive.dump");
  try {
    const file = await open(temporary, "wx+", 0o600);
    try {
      await postgres("la sauvegarde PostgreSQL", [
        "pg_dump", "--no-password", "--format=custom",
      ], { output: file.fd });
      await file.sync();
      await verifyArchive(file);
    } finally {
      await file.close();
    }
    // Le lien publie le fichier complet sur le même volume et échoue si le nom existe.
    await link(temporary, archive);
  } finally {
    await unlink(temporary).catch((error) => { if (error.code !== "ENOENT") throw error; });
    await rmdir(staging);
  }
  console.log("Sauvegarde PostgreSQL vérifiée et enregistrée.");
}

const countQuery = `
  SELECT
    (SELECT count(*) FROM public.editions),
    (SELECT count(*) FROM public.teams),
    (SELECT count(*) FROM public.riddle_solutions),
    (SELECT count(*) FROM public.boss_attempts WHERE status = 'succeeded'),
    (SELECT count(*) FROM public.arrivals)
`;

async function restore(archive, keep) {
  const file = await open(archive, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
  try {
    if (!(await file.stat()).isFile()) throw new ArchiveError("Sélectionne un fichier d’archive PostgreSQL.");
    const signature = Buffer.alloc(2);
    await file.read(signature, 0, signature.length, 0);
    const gzip = signature[0] === 0x1f && signature[1] === 0x8b;
    await verifyArchive(file, gzip);

    const target = "piste_restore_" + randomUUID().replaceAll("-", "");
    await postgres("la création de la base isolée", [
      "createdb", "--no-password", "--maintenance-db=postgres", "--template=template0", target,
    ], { target });

    let counts;
    try {
      await postgres("la restauration PostgreSQL", [
        "pg_restore", "--no-password", "--format=custom", "--exit-on-error", "--single-transaction",
        "--no-owner", "--no-privileges", `--dbname=${target}`,
      ], { input: file, gzip, target });
      const report = await postgres("la lecture du bilan", [
        "psql", "--no-password", "--no-psqlrc", "--no-align", "--tuples-only", "--quiet",
        "--set=ON_ERROR_STOP=1", `--dbname=${target}`, "--command", countQuery,
      ], { output: "pipe", target });
      counts = /^(\d+)\|(\d+)\|(\d+)\|(\d+)\|(\d+)$/.exec(report.trim());
      if (!counts) throw new ArchiveError("Le bilan PostgreSQL est illisible.");
    } finally {
      if (!keep || !counts) {
        await postgres(`la suppression de la base isolée ${target}`, [
          "dropdb", "--no-password", "--maintenance-db=postgres", "--if-exists", target,
        ], { target });
      }
    }

    const labels = ["Éditions", "Équipes", "Indices QR", "Fragments", "Arrivées"];
    labels.forEach((label, index) => console.log(`${label}\t${counts[index + 1]}`));
    if (keep) console.log(`Base isolée conservée ${target}`);
  } finally {
    await file.close();
  }
}

const [operation, path, ...options] = process.argv.slice(2);
const keep = operation === "restore" && options.length === 1 && options[0] === "--keep";
if (!path || path.startsWith("-") || !["backup", "restore"].includes(operation) || (options.length && !keep)) {
  console.error("node scripts/postgres-archive.mjs backup <chemin.dump>");
  console.error("node scripts/postgres-archive.mjs restore <chemin.dump> [--keep]");
  process.exitCode = 1;
} else {
  try {
    if (operation === "backup") await backup(resolve(path));
    else await restore(resolve(path), keep);
  } catch (error) {
    const fileErrors = {
      EEXIST: "Le fichier de destination existe déjà.",
      ENOENT: "Le fichier d’archive ou son dossier est introuvable.",
      EACCES: "Accès refusé au fichier ou au dossier de l’archive.",
      EPERM: "L’opération sur le fichier d’archive n’est pas autorisée.",
      ENOSPC: "Espace disque insuffisant pour l’archive.",
    };
    console.error(error instanceof ArchiveError ? error.message : fileErrors[error.code] ?? "L’opération sur l’archive a échoué.");
    process.exitCode = 1;
  }
}
