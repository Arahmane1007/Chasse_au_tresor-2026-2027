import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const motDePasse = "chasse-demo-longue-27";
const carnet = /\/carnet\/demo-2026-2027$/;

async function inscrireChef(page: Page, pseudo: string) {
  await page.goto("/");
  await page.getByRole("link", { name: "Entrer dans la chasse" }).click();
  await page.getByRole("link", { name: "Créer un compte de chef" }).click();
  await expect(page.getByRole("heading", { name: "Créer ton compte de chef" })).toBeVisible();
  await page.getByLabel("Pseudo").fill(pseudo);
  await page.getByLabel("Mot de passe", { exact: true }).fill(motDePasse);
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByRole("heading", { name: "Créer ton équipe" })).toBeVisible();
}

async function saisirEquipe(page: Page, nom: string) {
  await page.getByLabel("Nom de l’équipe").fill(nom);
  await page.getByRole("button", { name: "Créer l’équipe" }).click();
}

test("le QR ouvre le même carnet dans une seconde session et le chef retrouve son équipe", async ({ page, browser, baseURL }) => {
  const identifiant = randomUUID().slice(0, 8);
  const pseudo = "Chef-" + identifiant;
  const nomEquipe = "Les pisteurs " + identifiant;

  await inscrireChef(page, pseudo);
  await saisirEquipe(page, nomEquipe);
  await expect(page).toHaveURL(carnet);
  await expect(page.getByRole("heading", { name: nomEquipe })).toBeVisible();

  const invitation = page.getByRole("link", { name: "Ouvrir le lien d’invitation" });
  const lien = await invitation.getAttribute("href");
  expect(lien).toContain("/rejoindre#");
  expect(new URL(lien!).origin).toBe(baseURL);
  await expect(page.getByRole("img", { name: "QR d’invitation" })).toHaveAttribute("src", /^data:image\/png;base64,/);

  const deuxiemeTelephone = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    const coequipier = await deuxiemeTelephone.newPage();
    await coequipier.goto("/rejoindre#" + "0".repeat(43));
    await expect(coequipier.getByRole("main").getByRole("alert")).toContainText("Invitation introuvable");
    await coequipier.goto(lien!);
    await expect(coequipier).toHaveURL(carnet);
    await expect(coequipier.getByRole("heading", { name: nomEquipe })).toBeVisible();
    await expect(coequipier.getByRole("heading", { name: "Carnet partagé" })).toBeVisible();
    await expect(coequipier.getByRole("link", { name: "Ouvrir le lien d’invitation" })).toHaveCount(0);
    const coequipierSession = (await deuxiemeTelephone.cookies()).find((cookie) => cookie.name === "piste_session");
    const chefSession = (await page.context().cookies()).find((cookie) => cookie.name === "piste_session");
    expect(coequipierSession).toMatchObject({ httpOnly: true, secure: true });
    expect(chefSession?.value).not.toEqual(coequipierSession?.value);

    await coequipier.goto(lien!);
    await expect(coequipier).toHaveURL(carnet);
    expect((await deuxiemeTelephone.cookies()).find((cookie) => cookie.name === "piste_session")?.value).toBe(coequipierSession?.value);

    await page.getByRole("button", { name: "Se déconnecter" }).click();
    await expect(page).toHaveURL(/\/depart$/);
    if (!chefSession) throw new Error("La session du chef est absente");
    await page.context().addCookies([chefSession]);
    await page.goto("/carnet/demo-2026-2027");
    await expect(page).toHaveURL(/\/depart$/);

    await page.getByLabel("Pseudo").fill(pseudo.toLowerCase());
    await page.getByLabel("Mot de passe", { exact: true }).fill("mot-de-passe-inexact");
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Pseudo ou mot de passe incorrect.");
    await page.getByLabel("Mot de passe", { exact: true }).fill(motDePasse);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page).toHaveURL(carnet);
    await expect(page.getByRole("heading", { name: nomEquipe })).toBeVisible();
    await coequipier.reload();
    await expect(coequipier.getByRole("heading", { name: nomEquipe })).toBeVisible();
  } finally {
    await deuxiemeTelephone.close();
  }
});

test("un autre chef ne voit que son carnet et un nom d’équipe est unique dans l’édition", async ({ page, browser, baseURL }) => {
  const identifiant = randomUUID().slice(0, 8);
  const nomEquipe = "Équipe " + identifiant;
  await inscrireChef(page, "A-" + identifiant);
  await saisirEquipe(page, nomEquipe);
  await expect(page).toHaveURL(carnet);
  const lienA = await page.getByRole("link", { name: "Ouvrir le lien d’invitation" }).getAttribute("href");

  const autreSession = await browser.newContext({ baseURL });
  try {
    const autreChef = await autreSession.newPage();
    await inscrireChef(autreChef, "B-" + identifiant);
    await saisirEquipe(autreChef, "  ÉQUIPE   " + identifiant + "  ");
    await expect(autreChef.getByRole("main").getByRole("alert")).toContainText("Ce nom d’équipe est déjà utilisé.");
    const autreNom = "Les voisins " + identifiant;
    await saisirEquipe(autreChef, autreNom);
    await expect(autreChef).toHaveURL(carnet);
    await expect(autreChef.getByRole("heading", { name: autreNom })).toBeVisible();
    await autreChef.goto(lienA!);
    await expect(autreChef.getByText("Tu es déjà connecté.")).toBeVisible();
    await autreChef.goto("/carnet/demo-2026-2027");
    await expect(autreChef.getByRole("heading", { name: autreNom })).toBeVisible();
    await expect(autreChef.getByRole("heading", { name: nomEquipe })).toHaveCount(0);
  } finally {
    await autreSession.close();
  }
});

test("une invitation invalide et un accès sans session ne donnent aucun carnet", async ({ page }) => {
  await page.goto("/rejoindre#" + "0".repeat(43));
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Invitation introuvable");
  expect(await page.context().cookies()).toHaveLength(0);
  await page.goto("/carnet/demo-2026-2027");
  await expect(page).toHaveURL(/\/depart$/);
});
