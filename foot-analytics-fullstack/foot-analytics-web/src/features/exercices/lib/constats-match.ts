// src/features/exercices/lib/constats-match.ts
//
// Preparer un match depuis la bibliotheque : on lit les constats du rapport pre-match (ceux du moteur d'analyse, jamais
// inventes) et on les relie aux themes d'exercice qui y repondent. Les suggestions sont des regles simples, annoncees comme
// telles : un constat « l'adversaire encaisse beaucoup » suggere des exercices de transition et de finition.

import type { RapportPrematch } from "@/features/prematch/lib/prematch-types";

import type { Exercice } from "./exercice-types";

export interface ConstatMatch {
  id: string;
  /** « adversaire » : ce que dit le rapport sur lui ; « nous » : notre propre tendance. */
  source: "adversaire" | "nous";
  titre: string;
  detail: string;
  /** Themes d'exercice qui repondent a ce constat. */
  themes: string[];
}

const DEFENDRE = ["bloc", "repli", "1v1-def", "couverture"];
const PUNIR = ["tr-da", "contre-attaque", "finition", "pressing"];

/** Constats de l'adversaire (identifiants du moteur d'analyse) -> themes a travailler. */
const REGLES_ADVERSAIRE: { ids: string[]; reponse: string; themes: string[] }[] = [
  { ids: ["attaque-hausse", "forme-hausse", "serie-victoires", "serie-invaincu", "serie-marque"], reponse: "À contenir : bloc compact et duels défensifs", themes: DEFENDRE },
  { ids: ["defense-baisse", "defense-exterieur", "profil-grosses-defaites", "buts-contre-bords"], reponse: "À exploiter : transitions rapides et finition", themes: PUNIR },
  { ids: ["buts-pour-fin"], reponse: "À contrer : tenir physiquement jusqu'au bout", themes: ["endurance", "bloc", "repli"] },
];

/** Constats lisibles pour preparer le match : au plus `max`, les plus utiles d'abord. */
export function constatsDuMatch(rapport: RapportPrematch | null, max = 4): ConstatMatch[] {
  if (!rapport) return [];
  const nom = rapport.adversaire.clubNom;
  const out: ConstatMatch[] = [];

  for (const i of [...(rapport.analyse?.insights ?? [])].sort((a, b) => b.importance - a.importance)) {
    const regle = REGLES_ADVERSAIRE.find((r) => r.ids.includes(i.id));
    if (!regle || out.some((c) => c.themes === regle.themes)) continue;
    out.push({ id: `adv-${i.id}`, source: "adversaire", titre: `${nom} : ${i.titre.charAt(0).toLowerCase()}${i.titre.slice(1)}`, detail: `${i.detail} ${regle.reponse}.`, themes: regle.themes });
  }

  const moi = rapport.monEquipe;
  if (moi.defense === "baisse") {
    out.push({ id: "nous-defense", source: "nous", titre: "Notre défense se fragilise", detail: `${moi.bcm.toFixed(1).replace(".", ",")} but encaissé par match en moyenne sur la saison : à resserrer.`, themes: ["bloc", "repli", "couverture", "1v1-def"] });
  }
  if (moi.attaque === "baisse") {
    out.push({ id: "nous-attaque", source: "nous", titre: "Notre attaque s'essouffle", detail: `${moi.bpm.toFixed(1).replace(".", ",")} but marqué par match en moyenne sur la saison : à relancer.`, themes: ["finition", "centres", "combinaisons"] });
  }
  return out.slice(0, max);
}

/** Les exercices de la bibliotheque qui repondent au constat : ceux qui partagent le plus de themes, au plus `n`. */
export function exercicesPourConstat(constat: ConstatMatch, exercices: readonly Exercice[], n = 3): Exercice[] {
  return exercices
    .map((e) => ({ e, score: e.themes.filter((t) => constat.themes.includes(t)).length }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || Number(a.e.exemple) - Number(b.e.exemple) || a.e.nom.localeCompare(b.e.nom))
    .slice(0, n)
    .map((x) => x.e);
}
