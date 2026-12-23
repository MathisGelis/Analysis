// Les feuilles du club de demonstration : fictives, coherentes, toujours recentes, et lisibles par le vrai lecteur de PDF.

import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { anneeDebutPourDate } from "@/common/saison-date";
import { CLUB_DEMO, CLUBS_DEMO, POULES_DEMO } from "@/features/demo/donnees-demo";
import { calendrier, datesDesJournees, saisonDemo } from "@/features/demo/feuilles-demo";
import { feuilleFictive, modeDemo, verifierModeDemo } from "@/features/demo/mode-demo";
import { pdfFeuilleDemo } from "@/features/demo/pdf-demo";
import { SEED } from "@/features/seed/seed-data";
import { seedAutomatique } from "@/features/seed/garde-seed";

const JOUR = 86_400_000;
const lire = (d: string) => Date.parse(d.split("/").reverse().join("-"));

describe("mode demonstration", () => {
  it("ne s'active que sur « true », et coupe alors l'ancien jeu d'exemple", () => {
    expect([undefined, "", "1", "false", "TRUE"].some((v) => modeDemo({ MODE_DEMO: v }))).toBe(false);
    expect(modeDemo({ MODE_DEMO: "true" })).toBe(true);
    expect(seedAutomatique({ MODE_DEMO: "true", AUTO_SEED: "true" })).toBe(false);
  });
});

describe("configuration", () => {
  it("refuse une vraie base ou un mot de passe trop court ; sans le mode, ne verifie rien", () => {
    const demo = { MODE_DEMO: "true" };
    expect(() => verifierModeDemo({ ...demo, DATABASE_URL: "postgres://hote/base" })).toThrow("vraie base");
    expect(() => verifierModeDemo({ ...demo, DB_TYPE: "postgres" })).toThrow("vraie base");
    expect(() => verifierModeDemo({ ...demo, DEMO_MOT_DE_PASSE: "court" })).toThrow("12 caracteres");
    expect(() => verifierModeDemo({ ...demo, DEMO_MOT_DE_PASSE: "assez-long-ici" })).not.toThrow();
    expect(() => verifierModeDemo({ DATABASE_URL: "postgres://hote/base" })).not.toThrow();
  });
  it("tous les clubs inventes ont un numero reserve", () => {
    for (const c of CLUBS_DEMO) expect(feuilleFictive({ club_recevant_id: c.numeroFff, club_visiteur_id: c.numeroFff })).toBe(true);
    expect(feuilleFictive(null)).toBe(false);
  });
});

describe("calendrier et dates", () => {
  it("chaque club rencontre tous les autres deux fois, une fois sur chaque terrain", () => {
    const matchs = calendrier(10).flat();
    expect(matchs).toHaveLength(90);
    expect(new Set(matchs.map((m) => m.join("-"))).size).toBe(90);
    expect(calendrier(10).every((j) => new Set(j.flat()).size === 10)).toBe(true);
  });

  it.each(["2026-12-23", "2026-12-20", "2027-03-02", "2026-09-08", "2026-10-14", "2027-06-21", "2027-07-15", "2027-01-01"])(
    "le %s : des dimanches d'une seule saison, dans l'ordre",
    (jour) => {
      const dates = datesDesJournees(new Date(`${jour}T10:00:00Z`));
      const iso = dates.map((d) => new Date(d).toISOString().slice(0, 10));
      expect(new Set(iso.map(anneeDebutPourDate)).size).toBe(1);
      expect(dates).toEqual([...dates].sort((a, b) => a - b));
      expect(new Date(dates[10]).getUTCDay()).toBe(0);
    },
  );

  it("en pleine saison, le dernier match date de moins d'une semaine et le prochain est a venir", () => {
    for (let i = 0; i < 7; i++) {
      const maintenant = new Date(Date.UTC(2027, 1, 1 + i, 9));
      const dates = datesDesJournees(maintenant);
      const auj = Date.UTC(2027, 1, 1 + i);
      expect(auj - dates[10]).toBeGreaterThan(0);
      expect(auj - dates[10]).toBeLessThanOrEqual(7 * JOUR);
      expect(dates[11]).toBeGreaterThanOrEqual(auj);
    }
  });
});

describe("feuilles", () => {
  const s = saisonDemo(new Date("2026-12-23T10:00:00Z"));
  const toutes = [...s.feuilles, s.aImporter];

  it("les memes a date egale, avec des numeros tous differents", () => {
    expect(saisonDemo(new Date("2026-12-23T18:00:00Z"))).toEqual(s);
    expect(new Set(toutes.map((f) => f.numero_match)).size).toBe(toutes.length);
    expect(toutes).toHaveLength(POULES_DEMO.reduce((n, p) => n + (p.scores.length * p.clubs.length) / 2, 0));
  });

  it("chaque feuille se tient : onze titulaires, buts egaux au score, changements et cartons de joueurs presents", () => {
    for (const f of toutes) {
      const compos = [f.compo_recevante, f.compo_visiteuse];
      for (const c of compos) {
        expect(c.filter((j) => j.titulaire)).toHaveLength(11);
        expect(new Set(c.map((j) => j.licence)).size).toBe(c.length);
        expect(c.filter((j) => j.capitaine)).toHaveLength(1);
      }
      expect(f.buteurs.filter((b) => b.equipe === f.equipe_recevante)).toHaveLength(f.score_recevant);
      expect(f.buteurs.filter((b) => b.equipe === f.equipe_visiteuse)).toHaveLength(f.score_visiteur);
      const licences = new Set(compos.flat().map((j) => j.licence));
      for (const l of [...f.buteurs, ...f.cartons].map((x) => x.licence)) expect(licences.has(l)).toBe(true);
      for (const r of f.remplacements) {
        expect(licences.has(r.sortant_licence) && licences.has(r.entrant_licence)).toBe(true);
        expect(r.minute).toBeLessThan(91);
      }
    }
  });

  it("Sud-Lac encaisse plus d'un but sur deux apres l'heure de jeu : c'est ce que dit le fil du rendez-vous", () => {
    const numero = CLUBS_DEMO.find((c) => c.id === "demo-esl")!.numeroFff;
    const encaisses = toutes
      .filter((f) => f.poule === "C" && [f.club_recevant_id, f.club_visiteur_id].includes(numero))
      .flatMap((f) => f.buteurs.filter((b) => !b.equipe.startsWith("Étoile Sud-Lac")));
    expect(encaisses).toHaveLength(17);
    expect(encaisses.filter((b) => b.minute > 60)).toHaveLength(9);
  });

  it("la feuille laissee de cote est celle de dimanche dernier, a Hautebrise, gagnee 2 a 0", () => {
    expect(s.aImporter).toMatchObject({ date: "20/12/2026", equipe_recevante: "FC Hautebrise 1", score_recevant: 0, score_visiteur: 2 });
    expect(s.aImporter.club_visiteur_id).toBe(CLUB_DEMO.numeroFff);
    expect(Math.max(...s.feuilles.map((f) => lire(f.date)))).toBeLessThanOrEqual(lire(s.aImporter.date));
  });

  it("aucun club de l'ancien jeu d'exemple, qui portait de vrais noms", () => {
    const reels = SEED.clubs.map((c) => c.nom.toLowerCase());
    expect(CLUBS_DEMO.filter((c) => reels.includes(c.nom.toLowerCase()))).toEqual([]);
  });

  const python = process.env.PYTHON_BIN ?? "python3";
  const lecteur = spawnSync(python, ["-c", "import pdfplumber"]).status === 0;
  (lecteur ? it : it.skip)("le vrai lecteur retrouve toute la feuille dans le PDF", () => {
    const dossier = mkdtempSync(join(tmpdir(), "demo-pdf-"));
    try {
      const pdf = pdfFeuilleDemo(s.aImporter);
      writeFileSync(join(dossier, "f.pdf"), pdf);
      const r = spawnSync(python, [resolve(__dirname, "../../../parser/parse_fmi.py"), join(dossier, "f.pdf")], { encoding: "utf8" });
      expect(r.status).toBe(0);
      const lu = JSON.parse(r.stdout);
      const { journee: _journee, remplacements, ...attendu } = s.aImporter;
      expect(lu).toMatchObject(attendu);
      const cle = (x: { sortant_licence: string }) => x.sortant_licence;
      const trier = <T extends { sortant_licence: string }>(l: T[]) => [...l].sort((a, b) => cle(a).localeCompare(cle(b)));
      expect(trier(lu.remplacements)).toEqual(trier(remplacements));
      expect(pdf.toString("latin1")).toContain("EXEMPLE FICTIF");
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });
});
