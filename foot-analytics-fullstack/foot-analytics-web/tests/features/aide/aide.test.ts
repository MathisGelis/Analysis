// Le contenu de l'aide : chaque entree doit etre complete et ses liens doivent mener a une page qui existe.
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { AIDE, chercherAide, THEMES } from "@/features/aide/lib/aide";

const APP = path.resolve(__dirname, "../../../src/app");

describe("contenu de l'aide", () => {
  it("a des identifiants uniques", () => {
    const ids = AIDE.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(AIDE.map((e) => [e.id, e] as const))("%s : theme connu, question, reponse et liens valides", (_id, e) => {
    expect(THEMES).toContain(e.theme);
    expect(e.question.trim().length).toBeGreaterThan(10);
    expect(e.reponse.trim().length).toBeGreaterThan(30);
    for (const s of e.etapes ?? []) expect(s.trim().length).toBeGreaterThan(5);
    if (e.image) {
      expect(e.image.alt.trim().length, "texte alternatif").toBeGreaterThan(15);
      expect(existsSync(path.resolve(APP, "../../public", e.image.src.replace(/^\//, ""))), `capture absente : ${e.image.src}`).toBe(true);
    }
    if (e.lien) {
      expect(e.lien.href.startsWith("/")).toBe(true);
      expect(e.lien.libelle.trim().length).toBeGreaterThan(3);
      expect(existsSync(path.join(APP, e.lien.href, "page.tsx")), `page absente : ${e.lien.href}`).toBe(true);
    }
  });

  it("couvre les sujets de l'issue", () => {
    for (const id of ["importer-feuille", "equipe-saison", "lire-scores", "declarer-blessure", "saisie-direct", "export-prematch", "comptes-staff", "qui-voit-quoi", "droits-et-erreurs"]) {
      expect(AIDE.some((e) => e.id === id), id).toBe(true);
    }
  });

  it("ne contient aucune adresse e-mail ni numero de licence", () => {
    const tout = JSON.stringify(AIDE);
    expect(tout).not.toMatch(/@\w+\.\w+/);
    expect(tout).not.toMatch(/\b\d{7,}\b/);
  });

  it("la recherche ignore accents et casse, et exige tous les mots", () => {
    expect(chercherAide("BLESSURE").map((e) => e.id)).toContain("declarer-blessure");
    expect(chercherAide("feuille importer").map((e) => e.id)).toContain("importer-feuille");
    expect(chercherAide("zzzz")).toEqual([]);
    expect(chercherAide("")).toHaveLength(AIDE.length);
  });
});
