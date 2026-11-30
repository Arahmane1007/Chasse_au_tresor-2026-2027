import { randomUUID } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { expect, test, type Page } from "@playwright/test";
import { Pool } from "pg";

const databaseUrl = process.env.TEST_DATABASE_URL!;
const origin = "http://127.0.0.1:3218";
const edition = "demo-2026-2027";
const password = "lot-3-recette-mobile-27";

async function createTeam(page: Page, name: string, username: string) {
  await page.goto("/depart?mode=inscription");
  await expect(page.getByRole("heading", { name: "Créer ton compte de chef" })).toBeVisible();
  await page.getByLabel("Pseudo").fill(username);
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByRole("heading", { name: "Créer ton équipe" })).toBeVisible();
  await page.getByLabel("Nom de l’équipe").fill(name);
  await page.getByRole("button", { name: "Créer l’équipe" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

test("les deux téléphones partagent l’indice et le fragment, même après un renvoi", async ({ page, browser, request }) => {
  test.setTimeout(60_000);
  expect((await request.get("/api/jeu?edition=" + edition)).status()).toBe(401);

  const db = new Pool({ connectionString: databaseUrl });
  const suffix = randomUUID().slice(0, 8);
  const username = "boss-" + suffix;
  const riddleId = randomUUID();
  const postId = randomUUID();
  const otherPostId = randomUUID();
  const clue = "Dirige-toi vers la salle aux lanternes " + suffix;
  const fragment = "BOUSSOLE " + suffix;
  const guestContext = await browser.newContext({ baseURL: origin, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const bossContext = await browser.newContext({ baseURL: origin });
  const otherTeamContext = await browser.newContext({ baseURL: origin });
  const post = (actor: Page, data: object) => actor.evaluate(async (command) => {
    const response = await fetch("/api/jeu", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(command),
    });
    return { status: response.status, ok: response.ok, body: await response.json() };
  }, data);
  let previousStatus: string | undefined;
  try {
    const current = await db.query("SELECT status FROM editions WHERE slug = $1", [edition]);
    previousStatus = current.rows[0].status;
    await db.query("UPDATE editions SET status = 'preparation' WHERE slug = $1", [edition]);
    const hashValue = await hash(password);
    const bossUsers = await db.query("INSERT INTO leader_accounts (username, password_hash, role) VALUES ($1, $3, 'boss'), ($2, $3, 'boss') RETURNING id", [username, username + "-2", hashValue]);
    await db.query("INSERT INTO riddles (id, edition_id, title, prompt, answers, clue) SELECT $1, id, 'Signal secret', 'Quelle direction indique une boussole ?', ARRAY['nord'], $2 FROM editions WHERE slug = $3", [riddleId, clue, edition]);
    await db.query("INSERT INTO boss_posts (id, edition_id, boss_id, name, challenge, fragment) SELECT $1::uuid, id, $2::uuid, 'Balise radio', 'Aligne les trois symboles', $3 FROM editions WHERE slug = $4 UNION ALL SELECT $5::uuid, id, $6::uuid, 'Autre balise', 'Défi secondaire', 'AUTRE' FROM editions WHERE slug = $4", [postId, bossUsers.rows[0].id, fragment, edition, otherPostId, bossUsers.rows[1].id]);

    const firstName = "Équipe Nord " + suffix;
    const secondName = "Équipe Sud " + suffix;
    await createTeam(page, firstName, "nord-" + suffix);
    const invitation = await page.getByRole("link", { name: "Ouvrir le lien d’invitation" }).getAttribute("href");
    const guest = await guestContext.newPage();
    await guest.goto(invitation!);
    await expect(guest.getByRole("heading", { name: firstName })).toBeVisible();

    await page.goto("/enigmes/" + riddleId);
    await expect(page.getByText("Cette énigme s’ouvrira au lancement.")).toBeVisible();
    await expect(page.getByText("Quelle direction indique une boussole ?")).toHaveCount(0);
    await db.query("UPDATE editions SET status = 'in_progress' WHERE slug = $1", [edition]);
    await page.reload();
    await page.getByLabel("Ta réponse").fill("sud");
    await page.getByRole("button", { name: "Vérifier ma réponse" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Essaie une autre réponse.");
    const response = await Promise.all([page, guest].map((actor) => post(actor, { action: "answer", riddleId, answer: "  NÔRD  " })));
    for (const item of response) {
      expect(item.status).toBe(200);
      expect(item.body.clue).toBe(clue);
    }
    const solutions = await db.query("SELECT count(*)::int AS count FROM riddle_solutions WHERE riddle_id = $1", [riddleId]);
    expect(solutions.rows[0].count).toBe(1);
    await page.goto("/carnet/" + edition);
    await expect(page.getByText(clue)).toBeVisible();
    await expect(guest.getByText(clue)).toBeVisible({ timeout: 12_000 });

    const boss = await bossContext.newPage();
    await boss.goto("/depart");
    await boss.getByLabel("Pseudo").fill(username);
    await boss.getByLabel("Mot de passe", { exact: true }).fill(password);
    await boss.getByRole("button", { name: "Se connecter" }).click();
    await expect(boss.getByRole("heading", { name: "Espace boss" })).toBeVisible();
    const other = await otherTeamContext.newPage();
    await createTeam(other, secondName, "sud-" + suffix);
    await expect(other.getByText(clue)).toHaveCount(0);
    await boss.getByRole("button", { name: "Actualiser les équipes" }).click();
    await expect(boss.getByRole("option", { name: secondName })).toBeAttached();
    const teamRows = await db.query("SELECT id, name FROM teams WHERE name = ANY($1)", [[firstName, secondName]]);
    const firstTeam = teamRows.rows.find((row) => row.name === firstName).id;
    const secondTeam = teamRows.rows.find((row) => row.name === secondName).id;
    expect((await post(page, { action: "start", postId, teamId: firstTeam, attemptId: randomUUID() })).status).toBe(403);
    expect((await post(boss, { action: "start", postId: otherPostId, teamId: firstTeam, attemptId: randomUUID() })).status).toBe(403);
    const commands = [firstTeam, secondTeam].map((teamId) => ({ action: "start", postId, teamId, attemptId: randomUUID() }));
    const starts = await Promise.all(commands.map((command) => post(boss, command)));
    expect(starts.map((item) => item.status).sort()).toEqual([200, 409]);
    const winner = starts.findIndex((item) => item.ok);
    const attemptId = starts[winner].body.attempt.id;
    expect(attemptId).toBe(commands[winner].attemptId);
    expect((await post(boss, { action: "finish", attemptId, outcome: "ended" })).ok).toBe(true);
    const replay = await post(boss, commands[winner]);
    expect(replay.body).toMatchObject({ ok: true, outcome: "ended", fragment: null });
    await boss.reload();
    await boss.getByLabel("Équipe arrivée").selectOption(firstTeam);
    await boss.getByRole("button", { name: "Lancer le défi" }).click();
    await expect(boss.getByText("Défi en cours")).toBeVisible();
    await expect(guest.getByText("Aligne les trois symboles")).toBeVisible({ timeout: 12_000 });

    let lostAttempt: string | undefined;
    await boss.route("**/api/jeu", async (route) => {
      const data = route.request().postDataJSON();
      if (data.action !== "finish" || lostAttempt) return route.continue();
      const saved = await route.fetch();
      expect(saved.status()).toBe(200);
      lostAttempt = data.attemptId;
      await route.abort();
    });
    await boss.getByRole("button", { name: "Valider le défi" }).click();
    await expect(boss.getByRole("main").getByRole("alert")).toContainText("Validation à confirmer");
    await boss.getByRole("button", { name: "Valider le défi" }).click();
    await expect(boss.getByText("Fragment attribué")).toBeVisible();
    await expect(page.getByText(fragment)).toBeVisible({ timeout: 12_000 });
    await expect(guest.getByText(fragment)).toBeVisible({ timeout: 12_000 });
    await expect(other.getByText(fragment)).toHaveCount(0);

    const completed = await db.query("SELECT count(*)::int AS count FROM boss_attempts WHERE post_id = $1 AND status = 'succeeded'", [postId]);
    expect(completed.rows[0].count).toBe(1);
    await db.query("UPDATE editions SET status = 'closed' WHERE slug = $1", [edition]);
    expect((await post(boss, { action: "finish", attemptId: lostAttempt, outcome: "succeeded" })).ok).toBe(true);
    expect((await post(boss, { action: "start", postId, teamId: secondTeam, attemptId: randomUUID() })).status).toBe(409);
  } finally {
    await Promise.all([guestContext.close(), bossContext.close(), otherTeamContext.close()]);
    try {
      await db.query("DELETE FROM boss_attempts WHERE post_id = ANY($1)", [[postId, otherPostId]]);
      await db.query("DELETE FROM boss_posts WHERE id = ANY($1)", [[postId, otherPostId]]);
      await db.query("DELETE FROM riddle_solutions WHERE riddle_id = $1", [riddleId]);
      await db.query("DELETE FROM riddles WHERE id = $1", [riddleId]);
      await db.query("DELETE FROM leader_accounts WHERE username = ANY($1)", [[username, username + "-2"]]);
      if (previousStatus) await db.query("UPDATE editions SET status = $2 WHERE slug = $1", [edition, previousStatus]);
    } finally {
      await db.end();
    }
  }
});
