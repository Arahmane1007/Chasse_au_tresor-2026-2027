import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdir, open, readFile, unlink } from "node:fs/promises";
import { dirname } from "node:path";
import pg from "pg";

const teamCount = 300;
const validationCount = 50;
const opaqueToken = () => randomBytes(32).toString("base64url");
const digest = (value) => createHash("sha256").update(value).digest("hex");
const uuidPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const slugPattern = /^charge-[0-9a-f]{12}$/;

class LoadError extends Error {}

function databaseName(value) {
  try {
    const url = new URL(value);
    const name = decodeURIComponent(url.pathname.slice(1));
    if (["postgres:", "postgresql:"].includes(url.protocol) && /^[A-Za-z0-9_-]+_load$/.test(name)) return name;
  } catch {
    // La chaîne de connexion peut contenir des identifiants.
  }
  throw new LoadError("DATABASE_URL doit désigner une base PostgreSQL isolée dont le nom se termine par _load.");
}

function loadOrigins() {
  const { LOAD_BASE_URL: baseUrl, LOAD_ORIGIN: origin } = process.env;
  const localOrigin = /^http:\/\/127\.0\.0\.1(?::[1-9][0-9]{0,4})?$/;
  try {
    const canonical = new URL(origin);
    const sameHttps = canonical.protocol === "https:" && baseUrl === origin;
    const local = localOrigin.test(origin) && (baseUrl === "http://app:3000" || baseUrl === origin);
    if (canonical.origin === origin && (sameHttps || local)) return { baseUrl, origin };
  } catch {
    // L’erreur de parsing pourrait inclure une URL complète.
  }
  throw new LoadError("Définis LOAD_BASE_URL et LOAD_ORIGIN avec la même origine HTTPS ou avec les origines HTTP de la pile locale.");
}

async function seed(client, manifestPath, origins) {
  const editionId = randomUUID();
  const editionSlug = `charge-${randomBytes(6).toString("hex")}`;
  const postId = randomUUID();
  const bossId = randomUUID();
  const finalBossId = randomUUID();
  const teams = Array.from({ length: teamCount }, (_, index) => ({
    id: randomUUID(),
    leaderId: randomUUID(),
    name: `Équipe charge ${index + 1}`,
    inviteHash: digest(opaqueToken()),
    tokens: [opaqueToken(), opaqueToken()],
  }));
  const validations = Array.from({ length: validationCount }, (_, teamIndex) => ({
    teamIndex,
    riddleId: randomUUID(),
    answer: `reponse charge ${teamIndex + 1}`,
    clue: `Indice de charge ${teamIndex + 1}`,
  }));
  const reference = { teamId: teams[teamCount - 1].id, fragmentId: randomUUID(), fragment: "REPERE-CHARGE" };

  await mkdir(dirname(manifestPath), { mode: 0o700, recursive: true });
  const manifestFile = await open(manifestPath, "wx", 0o600).catch((error) => {
    if (error.code === "EEXIST") throw new LoadError("Le manifeste existe déjà. Indique un nouveau fichier.");
    throw error;
  });
  let commitStarted = false;
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL lock_timeout = '5s'");
    await client.query("LOCK TABLE editions, leader_accounts IN SHARE ROW EXCLUSIVE MODE");
    const { rows: [{ occupied }] } = await client.query(
      "SELECT EXISTS (SELECT 1 FROM editions) OR EXISTS (SELECT 1 FROM leader_accounts) AS occupied",
    );
    if (occupied) throw new LoadError("La base de charge contient déjà des données. Utilise une base migrée et vide.");

    await client.query(
      "INSERT INTO editions (id, slug, title, status, finale_phrase, finale_location) VALUES ($1, $2, $3, 'in_progress', $4, $5)",
      [editionId, editionSlug, "Recette de charge", reference.fragment, "Zone de charge"],
    );
    await client.query(
      "INSERT INTO leader_accounts (id, username) SELECT * FROM unnest($1::uuid[], $2::text[])",
      [teams.map(({ leaderId }) => leaderId), teams.map((_, index) => `charge-chef-${index + 1}`)],
    );
    await client.query(
      "INSERT INTO leader_accounts (id, username, role) VALUES ($1, 'charge-boss', 'boss'), ($2, 'charge-finale', 'final_boss')",
      [bossId, finalBossId],
    );
    await client.query(
      "INSERT INTO boss_posts (id, edition_id, boss_id, name, challenge, fragment, fragment_order, map_x, map_y) " +
      "VALUES ($1, $2, $3, 'Poste de charge', 'Défi synthétique', $4, 1, 50, 50)",
      [postId, editionId, bossId, reference.fragment],
    );
    await client.query(
      "INSERT INTO teams (id, leader_id, name, normalized_name, invite_token, edition_id, first_post_id) " +
      "SELECT id, leader_id, name, lower(name), invite, $5::uuid, $6::uuid " +
      "FROM unnest($1::uuid[], $2::uuid[], $3::text[], $4::text[]) " +
      "AS data(id, leader_id, name, invite)",
      [teams.map(({ id }) => id), teams.map(({ leaderId }) => leaderId), teams.map(({ name }) => name),
        teams.map(({ inviteHash }) => inviteHash), editionId, postId],
    );

    const sessions = teams.flatMap(({ id, leaderId, tokens }) => [
      { hash: digest(tokens[0]), leaderId, teamId: null },
      { hash: digest(tokens[1]), leaderId: null, teamId: id },
    ]);
    await client.query(
      "INSERT INTO sessions (token_hash, leader_id, team_id, expires_at) " +
      "SELECT token_hash, leader_id, team_id, clock_timestamp() + interval '1 day' " +
      "FROM unnest($1::text[], $2::uuid[], $3::uuid[]) AS data(token_hash, leader_id, team_id)",
      [sessions.map(({ hash }) => hash), sessions.map(({ leaderId }) => leaderId), sessions.map(({ teamId }) => teamId)],
    );
    await client.query(
      "INSERT INTO riddles (id, title, answers, clue, edition_id, prompt, required_for_finale) " +
      "SELECT id, title, ARRAY[answer], clue, $5::uuid, 'Énigme de charge', FALSE " +
      "FROM unnest($1::uuid[], $2::text[], $3::text[], $4::text[]) AS data(id, title, answer, clue)",
      [validations.map(({ riddleId }) => riddleId), validations.map((_, index) => `Énigme charge ${index + 1}`),
        validations.map(({ answer }) => answer), validations.map(({ clue }) => clue), editionId],
    );
    await client.query(
      "INSERT INTO boss_attempts (id, edition_id, post_id, team_id, status, fragment, ended_at) " +
      "VALUES ($1, $2, $3, $4, 'succeeded', $5, clock_timestamp())",
      [reference.fragmentId, editionId, postId, reference.teamId, reference.fragment],
    );
    const { rows: [{ arrival_order: arrivalOrder }] } = await client.query(
      "INSERT INTO arrivals (edition_id, team_id, validated_by) VALUES ($1, $2, $3) RETURNING arrival_order",
      [editionId, reference.teamId, finalBossId],
    );

    const manifest = {
      version: 1,
      ...origins,
      editionId,
      editionSlug,
      teams: teams.map(({ id, tokens }) => ({ id, tokens })),
      validations,
      reference: { ...reference, arrivalOrder },
    };
    await manifestFile.writeFile(JSON.stringify(manifest) + "\n");
    await manifestFile.sync();
    // Une réponse perdue à COMMIT ne permet pas de savoir si la base a été peuplée.
    commitStarted = true;
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    await manifestFile.close();
    if (!commitStarted) await unlink(manifestPath);
  }
  console.log(`${teamCount} équipes, ${teamCount * 2} sessions et ${validationCount} cas de validation préparés.`);
}

async function verify(client, manifestPath) {
  let manifest;
  try {
    manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  } catch {
    throw new LoadError("Manifeste illisible ou invalide.");
  }
  if (manifest?.version !== 1 || !uuidPattern.test(manifest.editionId) || !slugPattern.test(manifest.editionSlug)
    || !Array.isArray(manifest.teams) || manifest.teams.length !== teamCount
    || !Array.isArray(manifest.validations) || manifest.validations.length !== validationCount) {
    throw new LoadError("Manifeste incompatible avec cette recette de charge.");
  }

  const expected = new Map();
  for (const validation of manifest.validations) {
    const teamId = manifest.teams[validation?.teamIndex]?.id;
    if (!Number.isInteger(validation?.teamIndex) || !uuidPattern.test(teamId)
      || !uuidPattern.test(validation.riddleId) || typeof validation.clue !== "string" || !validation.clue) {
      throw new LoadError("Cas de validation invalide dans le manifeste.");
    }
    expected.set(`${teamId}:${validation.riddleId}`, validation.clue);
  }
  if (expected.size !== validationCount) throw new LoadError("Le manifeste contient des cas en double.");

  const { rows } = await client.query(
    "SELECT s.team_id, s.riddle_id, s.clue FROM editions e LEFT JOIN riddle_solutions s ON s.edition_id = e.id " +
    "WHERE e.id = $1 AND e.slug = $2",
    [manifest.editionId, manifest.editionSlug],
  );
  if (!rows.length) throw new LoadError("L’édition du manifeste est absente de la base de charge.");

  let unexpected = 0;
  for (const row of rows) {
    if (row.team_id === null) continue;
    const key = `${row.team_id}:${row.riddle_id}`;
    if (expected.get(key) !== row.clue) unexpected++;
    else expected.delete(key);
  }
  if (expected.size || unexpected) {
    throw new LoadError(`${expected.size} validation(s) attendue(s) absente(s) et ${unexpected} ligne(s) inattendue(s) ou en double.`);
  }
  console.log(`${validationCount} validations enregistrées une seule fois avec les indices attendus.`);
}

async function main() {
  const [command, manifestPath, ...extra] = process.argv.slice(2);
  if (!["seed", "verify"].includes(command) || !manifestPath || extra.length) {
    throw new LoadError("Utilisation : node scripts/preprod-load.mjs seed|verify <manifest.json>");
  }

  const connectionString = process.env.DATABASE_URL;
  const expectedName = databaseName(connectionString);
  const origins = command === "seed" ? loadOrigins() : null;
  const client = new pg.Client({ connectionString, connectionTimeoutMillis: 5_000 });
  try {
    await client.connect();
    const { rows: [{ name }] } = await client.query("SELECT current_database() AS name");
    if (name !== expectedName) throw new LoadError("La connexion ne cible pas la base isolée attendue.");
    if (command === "seed") await seed(client, manifestPath, origins);
    else await verify(client, manifestPath);
  } finally {
    await client.end();
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof LoadError ? error.message : "La préparation ou la vérification de charge a échoué.");
  process.exitCode = 1;
}
