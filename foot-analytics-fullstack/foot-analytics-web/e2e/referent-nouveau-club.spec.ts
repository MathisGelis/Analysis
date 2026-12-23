// Un nouveau club demarre seul : l'administrateur invite son referent par un lien, qui choisit son mot de passe, depose une feuille,
// designe son club, suit son equipe et invite un educateur. Independant des parcours : il cree ses propres comptes.

import { expect, test } from "@playwright/test";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { API_URL, WEB_PORT } from "../playwright.config";
import { MOT_DE_PASSE } from "./global-setup";

const BASE = `http://localhost:${WEB_PORT}`;
const FMI = path.resolve(__dirname, "../../foot-analytics-api/parser/tests/fixtures/FMI_reference_anonyme.pdf");
const lecteurDisponible = () => spawnSync(process.env.PYTHON_BIN ?? "python3", ["-c", "import pdfplumber"]).status === 0;

async function api(chemin: string, corps: unknown, jeton?: string) {
  const r = await fetch(`${API_URL}${chemin}`, {
    method: "POST", headers: { "Content-Type": "application/json", ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}) }, body: JSON.stringify(corps),
  });
  if (!r.ok) throw new Error(`${chemin} -> ${r.status} ${await r.text()}`);
  return r.json();
}

test("nouveau club : lien d'activation, feuilles, club, équipe et staff, jusqu'au tableau de bord", async ({ page, browser }) => {
  test.skip(!lecteurDisponible(), "PYTHON_BIN avec pdfplumber requis pour lire la feuille");
  test.setTimeout(150_000);
  const { token } = await api("/auth/login", { login: "AADMIN", password: MOT_DE_PASSE });
  const { id } = await api("/utilisateurs", { prenom: "Nora", nom: "Nouveau", role: "referent", nouveauClub: true }, token);
  const { jeton } = await api(`/utilisateurs/${id}/lien`, {}, token);

  await page.goto(`${BASE}/activation#${jeton}`);
  await expect(page.getByRole("heading", { name: "Bienvenue Nora" })).toBeVisible();
  await page.getByLabel(/^Mot de passe/).fill("Quatre-Mots-Bien-Choisis");
  await page.getByLabel("Le même, encore une fois").fill("Quatre-Mots-Bien-Choisis");
  await page.getByRole("button", { name: "Entrer dans l'application" }).click();

  // Sans club, toutes les pages ramenent a l'accueil.
  await page.waitForURL(`${BASE}/accueil`);
  const cgu = page.getByRole("dialog");
  await cgu.waitFor();
  if (await cgu.getByRole("checkbox").count()) await cgu.getByRole("checkbox").check();
  await cgu.getByRole("button").last().click();
  await expect(cgu).toHaveCount(0);
  await page.goto(`${BASE}/effectif`);
  await expect(page).toHaveURL(`${BASE}/accueil`);

  const continuer = page.getByRole("button", { name: "Continuer" });
  await expect(continuer).toBeDisabled();
  await page.locator("input[type=file]").first().setInputFiles(FMI);
  await expect(page.getByRole("heading", { name: "1 feuille lue" })).toBeVisible({ timeout: 60_000 });
  await continuer.click();

  await expect(page.getByRole("heading", { name: "Lequel est votre club ?" })).toBeVisible();
  await page.getByRole("button", { name: /Meys Grezieu/ }).click();
  await continuer.click();
  await expect(page.getByRole("heading", { name: "Vos équipes de la saison" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Seniors D2 Poule C/ })).toBeChecked();
  await continuer.click();

  await expect(page.getByRole("heading", { name: "Donnez l'accès à votre staff" })).toBeVisible();
  await page.getByLabel("Prénom et nom").fill("Eliot Educateur");
  await page.getByRole("button", { name: "Ajouter" }).click();
  const lien = await page.getByLabel("Lien de Eliot Educateur").inputValue();
  await page.reload(); // on ferme et on reprend : meme etape
  await expect(page.getByRole("heading", { name: "Donnez l'accès à votre staff" })).toBeVisible();
  await continuer.click();
  await expect(page.getByRole("heading", { name: /Meys Grezieu est prêt/ })).toBeVisible();
  await page.getByRole("button", { name: "Ouvrir mon tableau de bord" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Meys Grezieu/ })).toBeVisible();

  // L'educateur ouvre son lien une seule fois.
  const autre = await browser.newContext();
  const e = await autre.newPage();
  await e.goto(lien);
  await e.getByLabel(/^Mot de passe/).fill("Une-Autre-Phrase-Longue");
  await e.getByLabel("Le même, encore une fois").fill("Une-Autre-Phrase-Longue");
  await e.getByRole("button", { name: "Entrer dans l'application" }).click();
  await e.waitForURL(`${BASE}/`);
  await e.goto(lien);
  await expect(e).not.toHaveURL(/activation\/./); // le jeton reste dans le fragment
  await expect(e.getByRole("heading", { name: "Lien non valable" })).toBeVisible();
  await autre.close();
});
