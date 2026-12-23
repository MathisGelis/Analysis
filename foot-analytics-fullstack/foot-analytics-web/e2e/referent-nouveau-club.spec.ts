// Un nouveau club demarre seul : l'administrateur invite son referent par un lien, qui choisit son mot de passe, depose une feuille,
// designe son club, suit son equipe et invite un educateur. Un second referent, avec les memes feuilles, attend la validation de
// l'administrateur. Independant des parcours : il cree ses propres comptes, et ses feuilles avec le generateur du club fictif.

import { expect, test, type Page } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync } from "node:fs";
import path from "node:path";
import { API_URL, WEB_PORT } from "../playwright.config";
import { MOT_DE_PASSE } from "./global-setup";

const BASE = `http://localhost:${WEB_PORT}`;
const API = path.resolve(__dirname, "../../foot-analytics-api");
const CLUB = "Olympique Valdoise";

/** Trois feuilles du club fictif, ecrites en PDF. */
function feuilles(dossier: string): string[] {
  mkdirSync(dossier, { recursive: true });
  const code = `
    const { saisonDemo } = require("@/features/demo/feuilles-demo");
    const { pdfFeuilleDemo } = require("@/features/demo/pdf-demo");
    // Numeros FFF a part : 999001 est deja celui du club des autres parcours.
    const toutes = JSON.parse(JSON.stringify(saisonDemo(new Date()).feuilles).replace(/"9990(\\d\\d)"/g, '"9977$1"'));
    const duClub = toutes.filter((f) => [f.equipe_recevante, f.equipe_visiteuse].some((n) => n.toLowerCase().includes("valdoise")));
    const une = duClub.filter((f) => f.competition === duClub[0].competition).slice(0, 3);
    une.forEach((f, i) => require("fs").writeFileSync(require("path").join(process.env.DOSSIER, "f" + i + ".pdf"), pdfFeuilleDemo(f)));`;
  const r = spawnSync(process.execPath, ["-r", "ts-node/register/transpile-only", "-r", "tsconfig-paths/register", "-e", code], {
    cwd: API, env: { ...process.env, DOSSIER: dossier }, encoding: "utf8",
  });
  if (r.status !== 0) throw new Error(r.stderr);
  return readdirSync(dossier).map((f) => path.join(dossier, f));
}
const lecteurDisponible = () => spawnSync(process.env.PYTHON_BIN ?? "python3", ["-c", "import pdfplumber"]).status === 0;

async function api(chemin: string, corps: unknown, jeton?: string, method = "POST") {
  const r = await fetch(`${API_URL}${chemin}`, {
    method, headers: { "Content-Type": "application/json", ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}) }, body: JSON.stringify(corps),
  });
  if (!r.ok) throw new Error(`${chemin} -> ${r.status} ${await r.text()}`);
  return r.json();
}

/** L'administrateur invite ; la personne ouvre son lien, choisit son mot de passe et accepte les conditions. */
async function entrer(page: Page, admin: string, prenom: string): Promise<string> {
  const { id } = await api("/utilisateurs", { prenom, nom: "Nouveau", role: "referent", nouveauClub: true }, admin);
  const { jeton } = await api(`/utilisateurs/${id}/lien`, {}, admin);
  await page.goto(`${BASE}/activation#${jeton}`);
  await expect(page.getByRole("heading", { name: `Bienvenue ${prenom}` })).toBeVisible();
  await page.getByLabel(/^Mot de passe/).fill("Quatre-Mots-Bien-Choisis");
  await page.getByLabel("Le même, encore une fois").fill("Quatre-Mots-Bien-Choisis");
  await page.getByRole("button", { name: "Entrer dans l'application" }).click();
  await page.waitForURL(`${BASE}/accueil`);
  const cgu = page.getByRole("dialog");
  await cgu.waitFor();
  if (await cgu.getByRole("checkbox").count()) await cgu.getByRole("checkbox").check();
  await cgu.getByRole("button").last().click();
  await expect(cgu).toHaveCount(0);
  return id;
}

test("nouveau club : lien d'activation, feuilles, club, équipe et staff, jusqu'au tableau de bord", async ({ page, browser }, info) => {
  test.skip(!lecteurDisponible(), "PYTHON_BIN avec pdfplumber requis pour lire les feuilles");
  test.setTimeout(180_000);
  const { token } = await api("/auth/login", { login: "AADMIN", password: MOT_DE_PASSE });
  const pdf = feuilles(info.outputPath("feuilles"));
  expect(pdf).toHaveLength(3);
  await entrer(page, token, "Nora");

  // Sans club, toutes les pages ramenent a l'accueil.
  await page.goto(`${BASE}/effectif`);
  await expect(page).toHaveURL(`${BASE}/accueil`);

  const continuer = page.getByRole("button", { name: "Continuer" });
  await expect(continuer).toBeDisabled();
  await page.locator("input[type=file]").first().setInputFiles(pdf);
  await expect(page.getByRole("heading", { name: "3 feuilles lues" })).toBeVisible({ timeout: 60_000 });
  await continuer.click();

  await expect(page.getByRole("heading", { name: "Lequel est votre club ?" })).toBeVisible();
  await page.getByRole("button", { name: new RegExp(CLUB) }).click();
  await continuer.click();
  await expect(page.getByRole("heading", { name: "Vos équipes de la saison" })).toBeVisible();
  await expect(page.getByRole("checkbox")).toBeChecked();
  await continuer.click();

  await expect(page.getByRole("heading", { name: "Donnez l'accès à votre staff" })).toBeVisible();
  await page.getByLabel("Prénom et nom").fill("Eliot Educateur");
  await page.getByRole("button", { name: "Ajouter" }).click();
  const lien = await page.getByLabel("Lien de Eliot Educateur").inputValue();
  await page.reload(); // on ferme et on reprend : meme etape
  await expect(page.getByRole("heading", { name: "Donnez l'accès à votre staff" })).toBeVisible();
  await continuer.click();
  await expect(page.getByRole("heading", { name: `${CLUB} est prêt` })).toBeVisible();
  await page.getByRole("button", { name: "Ouvrir mon tableau de bord" }).click();
  await expect(page.getByRole("heading", { level: 1, name: CLUB })).toBeVisible();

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

  // Un second referent depose les memes feuilles : il ne prend pas le club, l'administrateur le valide, et la page suit aussitot.
  const second = await browser.newContext();
  const q = await second.newPage();
  const id = await entrer(q, token, "Solal");
  await q.locator("input[type=file]").first().setInputFiles(pdf);
  await expect(q.getByText("Contactez l'administrateur pour qu'il valide votre club")).toBeVisible({ timeout: 60_000 });
  await expect(q.getByRole("button", { name: "Continuer" })).toBeDisabled();
  const clubs = (await api("/clubs", undefined, token, "GET")) as { id: string; nom: string }[];
  await api(`/utilisateurs/${id}`, { clubId: clubs.find((c) => c.nom === CLUB)?.id }, token, "PATCH");
  await q.reload();
  await expect(q.getByRole("heading", { name: "Vos équipes de la saison" })).toBeVisible();
  await q.goto(`${BASE}/effectif`);
  await expect(q).toHaveURL(`${BASE}/effectif`);
  await second.close();
});
