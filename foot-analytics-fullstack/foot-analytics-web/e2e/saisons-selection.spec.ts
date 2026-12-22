// Selection d'equipe et de saison quand le club a plusieurs equipes par saison (poule + coupe) et que de nouvelles saisons
// arrivent par import pendant que l'application est ouverte. Independant des parcours : il cree ses propres equipes.

import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { API_URL, WEB_PORT } from "../playwright.config";
import { FIXTURES, MOT_DE_PASSE } from "./global-setup";

const BASE = `http://localhost:${WEB_PORT}`;
const fixtures = () => JSON.parse(readFileSync(FIXTURES, "utf8")) as { clubId: string; equipeId: string; equipe2425: string; saison2425: string; saison2526: string };

async function jeton(): Promise<string> {
  const r = await fetch(`${API_URL}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ login: "AADMIN", password: MOT_DE_PASSE }) });
  return ((await r.json()) as { token: string }).token;
}
const appeler = async (token: string, chemin: string, corps?: unknown) => {
  const r = await fetch(`${API_URL}${chemin}`, { method: corps ? "POST" : "GET", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: corps ? JSON.stringify(corps) : undefined });
  if (!r.ok) throw new Error(`${chemin} -> ${r.status} ${await r.text()}`);
  return r.json();
};

const selecteur = (page: Page) => page.locator("aside button.panel-inset").first();
async function choisirSaison(page: Page, nom: string) {
  await selecteur(page).click();
  await page.getByRole("dialog", { name: /Choix de la saison/ }).getByRole("button", { name: new RegExp(`^${nom}`) }).click();
  await expect(selecteur(page)).toContainText(nom);
  await page.waitForLoadState("networkidle");
  if (await page.getByRole("dialog", { name: /Choix de la saison/ }).count()) await page.keyboard.press("Escape");
}

test("saisons : changer de saison depuis la poule retombe sur la poule, jamais sur la coupe du club", async ({ page }) => {
  const f = fixtures();
  const token = await jeton();
  // L'import des feuilles cree aussi une equipe de coupe, de la meme categorie que la poule (listee avant elle par ordre alphabetique).
  for (const saisonId of [f.saison2526, f.saison2425]) {
    await appeler(token, "/equipes", { clubId: f.clubId, nom: "Seniors Coupe", categorie: "Seniors", competitionLibelle: "Coupe de France Seniors Phase 2", saisonId });
  }
  await page.goto("/login");
  await page.locator("input[placeholder=MLEMAIRE]").fill("AADMIN");
  await page.locator("input[type=password]").fill(MOT_DE_PASSE);
  await page.locator("button[type=submit]").click();
  await page.waitForURL((u) => u.pathname === "/");
  await page.context().addCookies([
    { name: "ownClubId", value: f.clubId, url: BASE },
    { name: "ownEquipeId", value: f.equipeId, url: BASE },
    { name: "ownSaisonId", value: f.saison2526, url: BASE },
  ]);
  await page.goto("/classement");
  await expect(selecteur(page)).toContainText("Seniors D2 Poule C");

  await choisirSaison(page, "2024-2025");
  await expect(selecteur(page)).toContainText("Seniors D2 Poule B");
  await expect(selecteur(page)).not.toContainText("Coupe");
  await choisirSaison(page, "2025-2026");
  await expect(selecteur(page)).toContainText("Seniors D2 Poule C");
  await expect(page.getByRole("heading", { name: "Classement", level: 1 })).toBeVisible();
  await expect(page.locator("header .h-section").first()).toContainText("Seniors D2");

  // Le menu range les equipes de championnat avant la coupe.
  await selecteur(page).click();
  const equipes = page.getByRole("dialog", { name: /Choix de la saison/ }).locator("li button");
  await expect(equipes.filter({ hasText: "Seniors Coupe" })).toHaveCount(1);
  const noms = await page.getByRole("dialog", { name: /Choix de la saison/ }).locator("ul").last().locator("li").allInnerTexts();
  expect(noms.at(-1)).toContain("Seniors Coupe");
  await page.keyboard.press("Escape");
});

test("saisons : une saison et une equipe creees par un import apparaissent dans le menu sans recharger la page", async ({ page }) => {
  const f = fixtures();
  const token = await jeton();
  await page.goto("/login");
  await page.locator("input[placeholder=MLEMAIRE]").fill("AADMIN");
  await page.locator("input[type=password]").fill(MOT_DE_PASSE);
  await page.locator("button[type=submit]").click();
  await page.waitForURL((u) => u.pathname === "/");
  await page.context().addCookies([{ name: "ownClubId", value: f.clubId, url: BASE }]);
  await page.goto("/classement");
  await selecteur(page).click();
  const menu = page.getByRole("dialog", { name: /Choix de la saison/ });
  await expect(menu).toBeVisible();
  await expect(menu).not.toContainText("2023-2024");
  await page.keyboard.press("Escape");

  // Un import de feuilles anciennes, pendant que l'application est ouverte : une saison et l'equipe du club.
  const saison = await appeler(token, "/saisons", { nom: "2023-2024", anneeDebut: 2023 });
  await appeler(token, "/equipes", {
    clubId: f.clubId, nom: "Seniors D2 Poule A", categorie: "Seniors", division: "D2", poule: "A",
    competitionLibelle: "Seniors D2 / Phase Unique", saisonId: saison.id,
  });

  await selecteur(page).click();
  await expect(menu).toContainText("2023-2024"); // relu a l'ouverture du menu, sans rechargement
  await menu.getByRole("button", { name: /^2023-2024/ }).click();
  await expect(selecteur(page)).toContainText("Seniors D2 Poule A");
});
