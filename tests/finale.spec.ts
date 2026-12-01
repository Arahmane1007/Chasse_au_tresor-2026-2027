import { randomBytes, randomUUID } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { expect, test, type Page } from "@playwright/test";
import { Pool } from "pg";

const origin = "http://127.0.0.1:3218";
const password = "recette-finale-lot-4";
const phrase = "LA HYÈNE SUIT LE NORD";

async function signIn(page: Page, pseudo: string, heading: string) {
  await page.goto("/depart");
  await page.getByLabel("Pseudo").fill(pseudo);
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
}

function command(page: Page, data: object) {
  return page.evaluate(async (payload) => {
    const response = await fetch("/api/jeu", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return { status: response.status, body: await response.json() };
  }, data);
}

async function fixture() {
  const db = new Pool({ connectionString: process.env.TEST_DATABASE_URL! });
  const suffix = randomUUID().slice(0, 8);
  const editionId = randomUUID();
  const slug = "finale-" + suffix;
  const riddle = randomUUID();
  const post = randomUUID();
  const names = ["Équipe Alpha", "Équipe Bêta", "Équipe Cèdre", "Équipe Dune"].map((name) => name + " " + suffix);
  const teams = names.map((name, index) => ({ id: randomUUID(), name, pseudo: "finale-j" + index + "-" + suffix }));
  const previous = await db.query("UPDATE editions SET status = 'preparation' WHERE status = 'in_progress' RETURNING id");
  const accounts: string[] = [];
  const cleanup = async () => {
    try {
      await db.query("DELETE FROM arrivals WHERE edition_id = $1", [editionId]);
      await db.query("DELETE FROM boss_attempts WHERE edition_id = $1", [editionId]);
      await db.query("DELETE FROM riddle_solutions WHERE edition_id = $1", [editionId]);
      await db.query("DELETE FROM boss_posts WHERE edition_id = $1", [editionId]);
      await db.query("DELETE FROM riddles WHERE edition_id = $1", [editionId]);
      await db.query("DELETE FROM teams WHERE edition_id = $1", [editionId]);
      await db.query("DELETE FROM leader_accounts WHERE id = ANY($1)", [accounts]);
      await db.query("DELETE FROM editions WHERE id = $1", [editionId]);
      if (previous.rowCount) await db.query("UPDATE editions SET status = 'in_progress' WHERE id = $1", [previous.rows[0].id]);
    } finally {
      await db.end();
    }
  };

  try {
    await db.query("INSERT INTO editions (id, slug, title, status, finale_phrase) VALUES ($1, $2, 'Recette finale', 'in_progress', $3)", [editionId, slug, phrase]);
    const hashValue = await hash(password);
    async function account(pseudo: string, role: string) {
      const result = await db.query("INSERT INTO leader_accounts (username, password_hash, role) VALUES ($1, $2, $3) RETURNING id", [pseudo, hashValue, role]);
      accounts.push(result.rows[0].id);
      return result.rows[0].id;
    }
    const finalBoss = "finale-boss-" + suffix;
    const admin = "finale-admin-" + suffix;
    await account(finalBoss, "final_boss");
    await account(admin, "admin");
    const boss = await account("finale-poste-" + suffix, "boss");
    await db.query("INSERT INTO riddles (id, edition_id, title, prompt, answers, clue) VALUES ($1, $2, 'Énigme', 'Quel signal ?', ARRAY['nord'], 'Cherche le nord.')", [riddle, editionId]);
    await db.query("INSERT INTO boss_posts (id, edition_id, boss_id, name, challenge, fragment) VALUES ($1, $2, $3, 'Balise', 'Défi de la boussole', 'NORD')", [post, editionId, boss]);
    const optionalRiddle = randomUUID();
    await db.query("INSERT INTO riddles (id, edition_id, title, prompt, answers, clue, required_for_finale) VALUES ($1, $2, 'Énigme bonus', 'Quel bonus ?', ARRAY['sud'], 'Bonus', false)", [optionalRiddle, editionId]);
    for (const [index, team] of teams.entries()) {
      const accountId = await account(team.pseudo, "leader");
      await db.query("INSERT INTO teams (id, edition_id, leader_id, name, normalized_name, invite_token) VALUES ($1, $2, $3, $4, $5, $6)", [team.id, editionId, accountId, team.name, team.name.toLowerCase(), randomBytes(32).toString("base64url")]);
      if (index < 3) {
        await db.query("INSERT INTO riddle_solutions (edition_id, riddle_id, team_id, clue) VALUES ($1, $2, $3, 'Cherche le nord.')", [editionId, riddle, team.id]);
      }
      if (index !== 2) {
        await db.query("INSERT INTO boss_attempts (edition_id, post_id, team_id, status, ended_at, fragment) VALUES ($1, $2, $3, 'succeeded', now(), 'NORD')", [editionId, post, team.id]);
      }
    }
    return { db, editionId, slug, teams, finalBoss, admin, optionalRiddle, cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

async function race(db: Pool, editionId: string, first: () => ReturnType<typeof command>, second: () => ReturnType<typeof command>) {
  const blocker = await db.connect();
  try {
    await blocker.query("BEGIN");
    await blocker.query("SELECT id FROM editions WHERE id = $1 FOR UPDATE", [editionId]);
    const firstResponse = first();
    const waiters = async () => {
      const result = await db.query(
        "SELECT count(*)::int AS count FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND query LIKE '%from \"editions\"%for update%'",
      );
      return result.rows[0].count;
    };
    await expect.poll(waiters).toBe(1);
    const secondResponse = second();
    await expect.poll(waiters).toBe(2);
    await blocker.query("COMMIT");
    return await Promise.all([firstResponse, secondResponse]);
  } finally {
    await blocker.query("ROLLBACK");
    blocker.release();
  }
}

test("la finale est contrôlée, les arrivées ordonnées et le classement publié à la clôture", async ({ page, browser, request }) => {
  test.setTimeout(60_000);
  expect((await request.get("/classement/demo-2026-2027")).status()).toBe(200);
  const game = await fixture();
  const final = await browser.newPage({ baseURL: origin });
  const otherFinal = await browser.newPage({ baseURL: origin });
  const admin = await browser.newPage({ baseURL: origin });
  try {
    const [alpha, beta, cedre, dune] = game.teams;
    const ranking = "/classement/" + game.slug;
    await signIn(page, alpha.pseudo, alpha.name);
    await expect(page.getByRole("heading", { name: "Finale débloquée" })).toBeVisible();
    await page.goto(ranking);
    await expect(page.getByText("Le classement sera visible après la clôture.")).toBeVisible();
    await expect(page.getByRole("table")).toHaveCount(0);
    await expect(page.getByText(beta.name)).toHaveCount(0);
    expect((await command(page, { action: "close", editionId: game.editionId, confirmed: true })).status).toBe(403);
    await page.goto("/carnet/" + game.slug);
    await expect(page.getByText(phrase)).toHaveCount(0);

    await signIn(final, game.finalBoss, "Pilotage de la finale");
    await expect(final.getByText(phrase)).toBeVisible();
    await signIn(admin, game.admin, "Pilotage de la finale");
    await expect(admin.getByText(phrase)).toHaveCount(0);
    await admin.getByRole("link", { name: "Voir le classement provisoire" }).click();
    await expect(admin.getByRole("table")).toBeVisible();
    await admin.getByRole("link", { name: "Retour au pilotage" }).click();
    await admin.getByRole("button", { name: "Clôturer l’édition" }).click();
    await expect(admin.getByRole("button", { name: "Confirmer la clôture" })).toBeVisible();

    const arrive = (teamId: string, confirmed = true) => ({ action: "arrive", editionId: game.editionId, teamId, confirmed });
    expect((await command(admin, arrive(beta.id))).status).toBe(403);
    expect((await command(final, arrive(beta.id, false))).status).toBe(400);
    expect((await command(final, arrive(cedre.id))).status).toBe(409);
    let dropped = false;
    await final.route("**/api/jeu", async (route) => {
      const payload = route.request().postDataJSON();
      if (payload?.action !== "arrive" || payload.teamId !== beta.id || dropped) return route.continue();
      const result = await route.fetch();
      expect(result.status()).toBe(200);
      dropped = true;
      await route.abort();
    });
    await final.getByLabel("Équipe arrivée").selectOption(beta.id);
    await final.getByLabel("La réponse orale est correcte").check();
    await final.getByRole("button", { name: "Valider l’arrivée" }).click();
    await expect(final.getByRole("main").getByRole("alert")).toContainText("Confirmation indisponible");
    expect((await game.db.query("SELECT status FROM editions WHERE id = $1", [game.editionId])).rows[0].status).toBe("in_progress");

    await signIn(otherFinal, game.finalBoss, "Pilotage de la finale");
    const [arrival, closure] = await race(game.db, game.editionId,
      () => command(otherFinal, arrive(alpha.id)),
      () => command(admin, { action: "close", editionId: game.editionId, confirmed: true }),
    );
    expect(arrival.status).toBe(200);
    expect(closure.status).toBe(200);
    await final.reload();
    await final.getByRole("button", { name: "Renvoyer la confirmation" }).click();
    await expect(final.getByText("Arrivée enregistrée")).toBeVisible();
    expect((await command(final, arrive(alpha.id))).body.arrival).toEqual(arrival.body.arrival);
    expect((await command(final, { action: "close", editionId: game.editionId, confirmed: true })).status).toBe(200);
    expect((await command(page, { action: "answer", riddleId: game.optionalRiddle, answer: "sud" })).status).toBe(409);
    await expect(page.getByRole("heading", { name: "Arrivée validée" })).toBeVisible({ timeout: 12_000 });
    await expect(page.getByRole("link", { name: "Voir le classement final" })).toBeVisible({ timeout: 12_000 });

    const published = await request.get(ranking);
    expect(published.status()).toBe(200);
    await page.goto(ranking);
    await expect(page.getByRole("heading", { name: "Classement final" })).toBeVisible();
    const rows = page.getByRole("row");
    await expect(rows.nth(1)).toContainText(beta.name);
    await expect(rows.nth(2)).toContainText(alpha.name);
    for (const team of [cedre, dune]) {
      await expect(rows.filter({ hasText: team.name }).getByRole("cell").first()).toHaveText("3");
    }
  } finally {
    await Promise.all([final.close(), otherFinal.close(), admin.close()]);
    await game.cleanup();
  }
});

test("une clôture gagnante bloque l’arrivée et publie les ex æquo même sans arrivée", async ({ browser, page }) => {
  test.setTimeout(60_000);
  const game = await fixture();
  const admin = await browser.newPage({ baseURL: origin });
  try {
    await game.db.query("UPDATE editions SET finale_phrase = $2 WHERE id = $1", [game.editionId, " \t "]);
    await signIn(page, game.finalBoss, "Pilotage de la finale");
    await expect(page.getByRole("button", { name: "Valider l’arrivée" })).toHaveCount(0);
    const unconfigured = await command(page, { action: "arrive", editionId: game.editionId, teamId: game.teams[0].id, confirmed: true });
    expect(unconfigured.status).toBe(409);
    expect(unconfigured.body.error).toContain("configurée");
    await game.db.query("UPDATE editions SET finale_phrase = $2 WHERE id = $1", [game.editionId, phrase]);
    await signIn(admin, game.admin, "Pilotage de la finale");
    expect((await command(admin, { action: "close", editionId: game.editionId, confirmed: false })).status).toBe(400);
    const [closure, arrival] = await race(game.db, game.editionId,
      () => command(admin, { action: "close", editionId: game.editionId, confirmed: true }),
      () => command(page, { action: "arrive", editionId: game.editionId, teamId: game.teams[0].id, confirmed: true }),
    );
    expect(closure.status).toBe(200);
    expect(arrival.status).toBe(409);
    await page.goto("/classement/" + game.slug);
    await expect(page.getByRole("heading", { name: "Classement final" })).toBeVisible();
    const rows = page.getByRole("row");
    const places = [];
    for (let index = 1; index <= 4; index++) places.push(await rows.nth(index).getByRole("cell").first().textContent());
    expect(places).toEqual(["1", "1", "3", "3"]);
    expect((await game.db.query("SELECT count(*)::int AS count FROM arrivals WHERE edition_id = $1", [game.editionId])).rows[0].count).toBe(0);
  } finally {
    await admin.close();
    await game.cleanup();
  }
});
