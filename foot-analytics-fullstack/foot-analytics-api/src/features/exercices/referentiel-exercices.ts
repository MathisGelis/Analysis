// src/features/exercices/referentiel-exercices.ts
//
// Reference lists of the exercise library: age categories and themes (grouped in families). The API is the single source
// of truth: it validates against these lists and serves them (GET /exercices/referentiel) so the front never copies them.

export interface SousTheme {
  id: string;
  nom: string;
}
export interface FamilleThemes {
  id: string;
  nom: string;
  sousThemes: SousTheme[];
}

export const CATEGORIES_EXERCICE = [
  "U6-U7",
  "U8-U9",
  "U10-U11",
  "U12-U13",
  "U14-U15",
  "U16-U17",
  "U18-U19",
  "Seniors",
  "Vétérans",
] as const;

const f = (id: string, nom: string, sous: [string, string][]): FamilleThemes => ({
  id,
  nom,
  sousThemes: sous.map(([sid, snom]) => ({ id: sid, nom: snom })),
});

export const FAMILLES_THEMES: FamilleThemes[] = [
  f("technique", "Technique individuelle", [
    ["conduite", "Conduite de balle"],
    ["dribble", "Dribble et feintes"],
    ["passes-courtes", "Passes courtes"],
    ["passes-longues", "Passes longues et changements de jeu"],
    ["controle", "Contrôle orienté"],
    ["frappe", "Frappe (près et loin)"],
    ["jeu-tete", "Jeu de tête"],
    ["jonglerie", "Jonglerie"],
    ["coordination-ballon", "Coordination avec ballon"],
  ]),
  f("offensif", "Organisation offensive", [
    ["sortie", "Sortie de balle"],
    ["possession", "Conservation et possession"],
    ["progression", "Progression par l'axe"],
    ["largeur", "Jeu sur les côtés"],
    ["centres", "Centres et finition"],
    ["entre-lignes", "Jeu entre les lignes"],
    ["combinaisons", "Combinaisons (une-deux, appels)"],
    ["1v1-off", "1 contre 1 offensif"],
    ["superiorite", "Supériorité numérique"],
    ["finition", "Finition devant le but"],
  ]),
  f("defensif", "Organisation défensive", [
    ["pressing", "Pressing haut"],
    ["bloc", "Bloc médian et bas"],
    ["repli", "Repli défensif"],
    ["1v1-def", "1 contre 1 défensif"],
    ["couverture", "Couverture et soutien"],
    ["zone", "Défense de zone"],
    ["inferiorite", "Défendre en infériorité"],
    ["duels-aeriens", "Duels aériens"],
  ]),
  f("transitions", "Transitions", [
    ["tr-da", "Défense vers attaque"],
    ["tr-ad", "Attaque vers défense"],
    ["contre-attaque", "Contre-attaque"],
    ["contre-pressing", "Réaction à la perte de balle"],
    ["recuperation", "Récupération et jeu vers l'avant"],
  ]),
  f("arretes", "Phases arrêtées", [
    ["corner-off", "Corners offensifs"],
    ["corner-def", "Corners défensifs"],
    ["cf-off", "Coups francs offensifs"],
    ["cf-def", "Coups francs défensifs (mur)"],
    ["touches", "Touches"],
    ["penalty", "Penaltys"],
    ["coup-envoi", "Coups d'envoi"],
  ]),
  f("physique", "Physique", [
    ["endurance", "Endurance"],
    ["vitesse", "Vitesse et agilité"],
    ["explosivite", "Explosivité et pliométrie"],
    ["force", "Force et gainage"],
    ["prevention", "Prévention des blessures"],
    ["mobilite", "Mobilité et souplesse"],
    ["coordination", "Coordination et appuis"],
  ]),
  f("gardien", "Gardien de but", [
    ["g-pied", "Jeu au pied"],
    ["g-arrets", "Plongeons et arrêts"],
    ["g-aerien", "Sorties aériennes"],
    ["g-1v1", "1 contre 1 du gardien"],
    ["g-relance", "Relance à la main"],
  ]),
  f("seance", "Jeux et séance", [
    ["echauffement", "Échauffement"],
    ["retour-calme", "Retour au calme"],
    ["jeux-reduits", "Jeux réduits"],
    ["match-theme", "Match à thème"],
    ["mental", "Concentration et communication"],
  ]),
];

export const IDS_THEMES: ReadonlySet<string> = new Set(FAMILLES_THEMES.flatMap((fam) => fam.sousThemes.map((s) => s.id)));
