import { hash } from "@node-rs/argon2";
import pg from "pg";

const connectionString = process.env.DATABASE_URL;
const username = process.env.ADMIN_PSEUDO?.trim().normalize("NFKC").toLocaleLowerCase("fr") ?? "";
const password = process.env.ADMIN_PASSWORD;

if (!connectionString) throw new Error("Définis DATABASE_URL vers la base déjà migrée.");
if (!/^[\p{L}\p{N}_.-]{3,32}$/u.test(username) || !password || password.length < 12 || Buffer.byteLength(password) > 256) {
  throw new Error("Renseigne ADMIN_PSEUDO et ADMIN_PASSWORD. Le mot de passe doit contenir au moins 12 caractères.");
}

const passwordHash = await hash(password, { memoryCost: 19_456, timeCost: 2, parallelism: 1 });
const client = new pg.Client({ connectionString });

try {
  await client.connect();
  const result = await client.query(
    "INSERT INTO leader_accounts (username, password_hash, role) VALUES ($1, $2, 'admin') ON CONFLICT (username) DO NOTHING",
    [username, passwordHash],
  );
  if (result.rowCount !== 1) throw new Error("Pseudo déjà utilisé.");
  console.log("Compte administrateur créé.");
} catch {
  console.error("Compte administrateur non créé. Vérifie la base, les migrations et la disponibilité du pseudo.");
  process.exitCode = 1;
} finally {
  await client.end();
}
