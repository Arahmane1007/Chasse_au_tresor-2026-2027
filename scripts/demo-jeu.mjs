import { hash } from "@node-rs/argon2";
import pg from "pg";
import QRCode from "qrcode";

const connectionString = process.env.DATABASE_URL;
const password = process.env.DEMO_BOSS_PASSWORD;
const database = connectionString ? new URL(connectionString) : null;
if (!database || !["localhost", "127.0.0.1"].includes(database.hostname)
  || !["/piste_hyene", "/piste_hyene_test"].includes(database.pathname)) {
  throw new Error("La démonstration nécessite une base locale piste_hyene ou piste_hyene_test.");
}
if (!password || password.length < 12 || Buffer.byteLength(password) > 256) {
  throw new Error("Définis DEMO_BOSS_PASSWORD avec au moins douze caractères.");
}

const username = "boss-demo";
const riddleId = "90000000-0000-4000-8000-000000000001";
const postId = "90000000-0000-4000-8000-000000000002";
const origin = process.env.APP_ORIGIN || "http://localhost:3000";
const url = new URL("/enigmes/" + riddleId, origin).href;
const client = new pg.Client({ connectionString });
const passwordHash = await hash(password, { memoryCost: 19_456, timeCost: 2, parallelism: 1 });

await client.connect();
try {
  await client.query("BEGIN");
  const edition = await client.query(
    "SELECT id, status FROM editions WHERE slug = 'demo-2026-2027' FOR UPDATE",
  );
  if (!edition.rowCount || edition.rows[0].status === "closed") {
    throw new Error("Charge une édition de démonstration ouverte avec scripts/edition-demo.sql.");
  }
  const editionId = edition.rows[0].id;
  const accounts = new Map();
  for (const [pseudo, role] of [[username, "boss"], ["finale-demo", "final_boss"], ["admin-demo", "admin"]]) {
    const account = await client.query(
      "INSERT INTO leader_accounts (username, password_hash, role) VALUES ($1, $2, $3) " +
        "ON CONFLICT (username) DO UPDATE SET password_hash = EXCLUDED.password_hash " +
        "WHERE leader_accounts.role = EXCLUDED.role RETURNING id",
      [pseudo, passwordHash, role],
    );
    if (!account.rowCount) throw new Error("Le pseudo " + pseudo + " est déjà associé à un autre rôle.");
    accounts.set(role, account.rows[0].id);
  }

  await client.query(
    "INSERT INTO riddles (id, edition_id, title, prompt, answers, clue, hideout) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING",
    [riddleId, editionId, "Le signal du nord", "Quelle direction indique une boussole ?", ["nord", "le nord"], "Cherche la lanterne près du poste radio.", "Près du panneau de départ"],
  );
  await client.query(
    "INSERT INTO boss_posts (id, edition_id, boss_id, name, challenge, fragment, location, map_x, map_y, fragment_order) VALUES ($1, $2, $3, $4, $5, $6, 'Hall des lanternes', 52, 43, 1) ON CONFLICT (id) DO NOTHING",
    [postId, editionId, accounts.get("boss"), "Poste radio", "Remets les trois symboles dans l’ordre indiqué par le boss.", "BOUSSOLE"],
  );
  await client.query(
    "UPDATE editions SET status = 'in_progress', finale_phrase = COALESCE(finale_phrase, 'BOUSSOLE'), finale_location = COALESCE(finale_location, 'Salle de la lanterne') WHERE id = $1",
    [editionId],
  );
  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}

await QRCode.toFile("demo-enigme.png", url, { width: 512, margin: 4 });
console.log("QR prêt dans demo-enigme.png");
console.log("Énigme", url);
console.log("Comptes de démonstration", username + ", finale-demo, admin-demo");
