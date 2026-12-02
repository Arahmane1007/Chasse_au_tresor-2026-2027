import { createHash, randomUUID } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { expect, test, type Page } from "@playwright/test";
import { Pool } from "pg";

const origin = "http://127.0.0.1:3218";
const password = "recette-organisation-51";
const updatedPassword = "recette-chef-renouvelee-51";

test.use({ actionTimeout: 12_000 });

async function credentials(page: Page, pseudo: string, secret = password) {
  await page.getByLabel("Pseudo").fill(pseudo);
  await page.getByLabel("Mot de passe", { exact: true }).fill(secret);
  await page.getByRole("button", { name: "Se connecter", exact: true }).click();
}

async function openDetails(page: Page, name: string) {
  const title = page.locator("summary").getByText(name, { exact: true });
  await title.click();
  return page.locator("details[open]").filter({ has: title });
}

async function activation(page: Page, link: string) {
  await page.goto(link);
  await expect(page.getByRole("heading", { name: "Activer mon accès" })).toBeVisible();
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByLabel("Confirmer le mot de passe").fill(password);
  await page.getByRole("button", { name: "Activer mon compte" }).click();
}

test("l’espace organisateur demande une connexion", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/depart$/);
});

test("l’admin prépare l’édition, imprime ses QR, invite le boss et lance le jeu", async ({ page, browser, request }) => {
  test.setTimeout(100_000);
  const db = new Pool({ connectionString: process.env.TEST_DATABASE_URL! });
  const id = randomUUID().slice(0, 8);
  const slug = "organisation-" + id;
  const alpha = "Équipe radio " + id;
  const admin = "admin-" + id;
  const boss = "boss-" + id;
  const finalBoss = "boss-final-" + id;
  const chef = "chef-" + id;
  const email = "echec-" + id + "@example.test";
  const finalEmail = "rejet-" + id + "@example.test";
  const title = "Chasse des lanternes " + id;
  const riddle = "L’énigme radio " + id;
  const post = "Balise du nord " + id;
  let editionId: string | undefined;
  let previous: string | undefined;
  const qrPreview = await browser.newPage({ baseURL: origin });
  const worker = await browser.newPage({ baseURL: origin });
  const player = await browser.newPage({ baseURL: origin });
  const staffCard = page.getByRole("article").filter({ has: page.getByRole("heading", { name: boss, exact: true }) });
  const messages = async (recipient = email) => {
    const response = await request.get("http://127.0.0.1:3220/messages", { params: { to: recipient } });
    expect(response.ok()).toBe(true);
    return await response.json() as { textContent: string; sender: { email: string }; to: { email: string }[] }[];
  };

  try {
    const active = await db.query("UPDATE editions SET status = 'preparation' WHERE status = 'in_progress' RETURNING id");
    previous = active.rows[0]?.id;
    await db.query("INSERT INTO leader_accounts (username, password_hash, role) VALUES ($1, $2, 'admin')", [admin, await hash(password)]);
    await page.goto("/admin");
    await credentials(page, admin);
    await page.getByRole("link", { name: "Organiser une édition" }).click();
    await expect(page.getByRole("heading", { name: "Organisation de la chasse" })).toBeVisible();

    const newEdition = await openDetails(page, "Nouvelle édition");
    await newEdition.getByLabel("Titre de l’édition").fill(title);
    await newEdition.getByLabel("Identifiant de l’édition").fill(slug);
    await newEdition.getByLabel("Réponse finale").fill("LA BOUSSOLE");
    await newEdition.getByLabel("Chambre finale").fill("Salle de la lanterne");
    await newEdition.getByRole("button", { name: "Créer l’édition" }).click();
    await expect(page.getByLabel("Édition sélectionnée").locator("option:checked")).toHaveText(title);
    editionId = (await db.query("SELECT id FROM editions WHERE slug = $1", [slug])).rows[0].id;

    await page.getByRole("link", { name: "Boss", exact: true }).click();
    await page.getByLabel("Pseudo").fill(boss);
    await page.getByLabel("Adresse e-mail").fill(email);
    await page.getByLabel("Rôle").selectOption("boss");
    await page.getByRole("button", { name: "Envoyer l’invitation", exact: true }).click();
    await expect(staffCard.getByText("Échec de l’envoi")).toBeVisible();
    expect(await messages()).toHaveLength(0);
    await worker.goto("/depart");
    await credentials(worker, boss);
    await expect(worker.getByRole("main").getByRole("alert")).toContainText("Pseudo ou mot de passe incorrect");

    await staffCard.getByRole("button", { name: "Renvoyer l’invitation" }).click();
    await expect(staffCard.getByText("Invitation envoyée", { exact: true })).toBeVisible();
    const firstMail = (await messages())[0];
    expect(firstMail.sender.email).toBe("chasse@example.test");
    expect(firstMail.to).toEqual([{ email }]);
    const firstLink = firstMail.textContent.match(/https?:\/\/[^\s]+\/activation#[A-Za-z0-9_-]{43}/)?.[0];
    expect(firstLink).toBeTruthy();
    const token = new URL(firstLink!).hash.slice(1);
    const invitation = await db.query("SELECT token_hash FROM staff_invitations WHERE email = $1", [email]);
    expect(invitation.rows[0].token_hash).toBe(createHash("sha256").update(token).digest("hex"));
    await db.query("UPDATE staff_invitations SET expires_at = now() - interval '1 minute' WHERE email = $1", [email]);
    await activation(worker, firstLink!);
    await expect(worker.getByRole("main").getByRole("alert")).toContainText("a expiré");

    await staffCard.getByRole("button", { name: "Renvoyer l’invitation" }).click();
    await expect.poll(async () => (await messages()).length).toBe(2);
    const link = (await messages())[1].textContent.match(/https?:\/\/[^\s]+\/activation#[A-Za-z0-9_-]{43}/)?.[0];
    expect(link).toBeTruthy();
    expect(link).not.toBe(firstLink);
    await activation(worker, link!);
    await expect(worker.getByRole("status")).toContainText("Compte activé");
    await worker.goto("/depart");
    await activation(worker, link!);
    await expect(worker.getByRole("main").getByRole("alert")).toContainText("invalide");

    await page.getByLabel("Pseudo").fill(finalBoss);
    await page.getByLabel("Adresse e-mail").fill(finalEmail);
    await page.getByLabel("Rôle").selectOption("final_boss");
    await page.getByRole("button", { name: "Envoyer l’invitation", exact: true }).click();
    const finalCard = page.getByRole("article").filter({ has: page.getByRole("heading", { name: finalBoss, exact: true }) });
    await expect(finalCard.getByText("Invitation envoyée", { exact: true })).toBeVisible();
    const finalLink = (await messages(finalEmail))[0].textContent.match(/https?:\/\/[^\s]+\/activation#[A-Za-z0-9_-]{43}/)?.[0];
    expect(finalLink).toBeTruthy();
    await finalCard.getByRole("button", { name: "Renvoyer l’invitation" }).click();
    await expect(finalCard.getByText("Échec de l’envoi")).toBeVisible();
    expect(await messages(finalEmail)).toHaveLength(1);
    await activation(worker, finalLink!);
    await expect(worker.getByRole("status")).toContainText("Compte activé");

    await page.getByRole("link", { name: "Édition", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Énigmes", exact: true })).toBeVisible();
    const riddleFields = await openDetails(page, "Nouvelle énigme");
    await riddleFields.getByLabel("Titre de l’énigme").fill(riddle);
    await riddleFields.getByLabel("Énoncé").fill("Quelle direction indique la balise ?");
    await riddleFields.getByLabel("Réponses acceptées").fill("nord\nle nord");
    await riddleFields.getByLabel("Indice").fill("Cherche la lanterne dans le hall.");
    await riddleFields.getByLabel("Cachette").fill("Derrière le panneau de départ");
    await riddleFields.getByLabel("Position horizontale (%)").fill("25");
    await riddleFields.getByLabel("Position verticale (%)").fill("35");
    await riddleFields.getByRole("button", { name: "Enregistrer l’énigme" }).click();
    await expect(page.locator("summary").getByText(riddle, { exact: true })).toBeVisible();

    const postFields = await openDetails(page, "Nouveau poste");
    await postFields.getByLabel("Nom du poste").fill(post);
    await postFields.getByLabel("Défi", { exact: true }).fill("Trouver la balise radio.");
    await postFields.getByLabel("Fragment", { exact: true }).fill("BOUSSOLE");
    await postFields.getByLabel("Emplacement").fill("Hall des lanternes");
    await postFields.getByLabel("Position horizontale (%)").fill("42");
    await postFields.getByLabel("Position verticale (%)").fill("58");
    await postFields.getByLabel("Ordre du fragment").fill("1");
    await postFields.getByLabel("Boss affecté").selectOption({ label: boss });
    await postFields.getByRole("button", { name: "Enregistrer le poste" }).click();
    await expect(page.locator("summary").getByText(post, { exact: true })).toBeVisible();

    const printUrl = await page.getByRole("link", { name: "Voir les QR à imprimer" }).getAttribute("href");
    await qrPreview.goto("/depart");
    await credentials(qrPreview, admin);
    await expect(qrPreview.getByRole("link", { name: "Organiser une édition" })).toBeVisible();
    await qrPreview.goto(printUrl!);
    await expect(qrPreview.getByRole("img", { name: "QR de départ" })).toHaveAttribute("src", /^data:image\/png;base64,/);
    await expect(qrPreview.getByRole("img", { name: "QR de l’énigme " + riddle })).toBeVisible();
    await expect(qrPreview.getByText("Derrière le panneau de départ")).toBeVisible();
    await qrPreview.evaluate(() => { window.print = () => { document.documentElement.dataset.printed = "true"; }; });
    await qrPreview.getByRole("button", { name: "Imprimer les QR" }).click();
    await expect(qrPreview.locator("html")).toHaveAttribute("data-printed", "true");
    const startUrl = await qrPreview.locator('a[href*="/depart?edition="]').getAttribute("href");
    expect(new URL(startUrl!).searchParams.get("edition")).toBe(slug);
    const riddleUrl = await qrPreview.locator('a[href*="/enigmes/"]').getAttribute("href");

    await player.goto(riddleUrl!);
    expect(new URL(player.url()).searchParams.get("edition")).toBe(slug);
    await expect(player.getByRole("link", { name: "Créer un compte de chef" })).toBeVisible();
    await player.goto(startUrl!);
    await expect(player.getByText(title)).toBeVisible();
    await player.getByRole("link", { name: "Créer un compte de chef" }).click();
    await expect(player.getByRole("heading", { name: "Créer ton compte de chef" })).toBeVisible();
    await player.getByLabel("Pseudo").fill(chef);
    await player.getByLabel("Mot de passe", { exact: true }).fill(password);
    await player.getByRole("button", { name: "Créer mon compte" }).click();
    await player.getByLabel("Nom de l’équipe").fill(alpha);
    await player.getByRole("button", { name: "Créer l’équipe" }).click();
    await expect(player).toHaveURL(new RegExp("/carnet/" + slug + "$"));
    await expect(player.getByRole("heading", { name: "Premier défi attribué" })).toHaveCount(0);
    await player.goto(printUrl!);
    await expect(player).toHaveURL(new RegExp("/carnet/" + slug + "$"));

    await page.getByRole("link", { name: "Équipes", exact: true }).click();
    const team = page.getByRole("article").filter({ has: page.getByRole("heading", { name: alpha, exact: true }) });
    await team.getByRole("combobox", { name: "Premier défi", exact: true }).selectOption({ label: post });
    await team.getByRole("button", { name: "Attribuer le premier défi" }).click();
    await expect(team.getByText("Premier défi enregistré.")).toBeVisible();
    await team.getByText("Récupération de l’accès du chef", { exact: true }).click();
    await team.getByLabel("Nouveau mot de passe").fill(updatedPassword);
    await team.getByRole("button", { name: "Réinitialiser le mot de passe" }).click();
    await expect(team.getByText("Mot de passe réinitialisé.", { exact: false })).toBeVisible();
    await player.goto("/carnet/" + slug);
    await expect(player).toHaveURL(/\/depart$/);
    await player.goto(startUrl!);
    await credentials(player, chef, updatedPassword);
    await expect(player).toHaveURL(new RegExp("/carnet/" + slug + "$"));

    await page.getByRole("link", { name: "Pilotage", exact: true }).click();
    await page.getByLabel("Confirmer le lancement").check();
    await page.getByRole("button", { name: "Lancer la chasse" }).click();
    await expect(page.getByText("En cours", { exact: true })).toBeVisible();
    await expect(player.getByRole("heading", { name: "Premier défi attribué" })).toBeVisible({ timeout: 12_000 });
    await expect(player.getByRole("img", { name: "Plan du campus de l’ESP" })).toBeVisible();
    await expect(player.getByText("QR 1", { exact: true })).toBeVisible();
    await expect(player.getByText(riddle)).toHaveCount(0);
    await player.goto(riddleUrl!);
    await expect(player.getByText("Quelle direction indique la balise ?")).toBeVisible();

    await worker.goto("/depart");
    await credentials(worker, boss);
    await expect(worker.getByRole("heading", { name: post })).toBeVisible();
  } finally {
    await Promise.all([qrPreview.close(), worker.close(), player.close()]);
    try {
      const target = editionId ?? (await db.query("SELECT id FROM editions WHERE slug = $1", [slug])).rows[0]?.id;
      if (target) {
        await db.query("DELETE FROM teams WHERE edition_id = $1", [target]);
        await db.query("DELETE FROM boss_posts WHERE edition_id = $1", [target]);
        await db.query("DELETE FROM riddles WHERE edition_id = $1", [target]);
        await db.query("DELETE FROM editions WHERE id = $1", [target]);
      }
      await db.query("DELETE FROM leader_accounts WHERE username = ANY($1)", [[admin, boss, finalBoss, chef]]);
      if (previous) await db.query("UPDATE editions SET status = 'in_progress' WHERE id = $1", [previous]);
    } finally {
      await db.end();
    }
  }
});

test("un boss invité sans pseudo choisit son pseudo à l’activation et se connecte par e-mail ou pseudo", async ({ page, browser, request }) => {
  test.setTimeout(60_000);
  const db = new Pool({ connectionString: process.env.TEST_DATABASE_URL! });
  const id = randomUUID().slice(0, 8);
  const admin = "admin-perso-" + id;
  const email = "perso-" + id + "@example.test";
  const chosenPseudo = "mon-pseudo-" + id;
  const worker = await browser.newPage({ baseURL: origin });

  try {
    await db.query("INSERT INTO leader_accounts (username, password_hash, role) VALUES ($1, $2, 'admin')", [admin, await hash(password)]);
    await page.goto("/admin");
    await credentials(page, admin);
    await page.getByRole("link", { name: "Organiser une édition" }).click();
    await expect(page.getByRole("heading", { name: "Organisation de la chasse" })).toBeVisible();
    await page.getByRole("link", { name: "Boss", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Invitations et activation" })).toBeVisible();

    await page.getByLabel("Adresse e-mail").fill(email.toUpperCase());
    await page.getByLabel("Rôle").selectOption("boss");
    await page.getByRole("button", { name: "Envoyer l’invitation", exact: true }).click();
    await expect(page.getByText("Invitation envoyée.", { exact: true })).toBeVisible();

    const response = await request.get("http://127.0.0.1:3220/messages", { params: { to: email } });
    expect(response.ok()).toBe(true);
    const mails = await response.json() as { textContent: string }[];
    expect(mails).toHaveLength(1);
    const link = mails[0].textContent.match(/https?:\/\/[^\s]+\/activation#[A-Za-z0-9_-]{43}/)?.[0];
    expect(link).toBeTruthy();

    await worker.goto(link!);
    await worker.getByLabel("Pseudo").fill(chosenPseudo);
    await worker.getByLabel("Mot de passe", { exact: true }).fill(password);
    await worker.getByLabel("Confirmer le mot de passe").fill(password);
    await worker.getByRole("button", { name: "Activer mon compte" }).click();
    await expect(worker.getByRole("status")).toContainText("Compte activé");
    await expect(worker.getByRole("status")).toContainText(chosenPseudo);

    // Connexion par adresse e-mail (insensible à la casse)
    await worker.goto("/depart");
    await credentials(worker, email.toUpperCase());
    await expect(worker).toHaveURL(/\/boss$/);
    await worker.getByRole("button", { name: "Se déconnecter" }).click();
    await expect(worker).toHaveURL(/\/depart$/);

    // Connexion par le pseudo choisi
    await credentials(worker, chosenPseudo);
    await expect(worker).toHaveURL(/\/boss$/);
  } finally {
    await worker.close();
    try {
      await db.query("DELETE FROM leader_accounts WHERE username = ANY($1)", [[admin, chosenPseudo, "perso-" + id]]);
    } finally {
      await db.end();
    }
  }
});
