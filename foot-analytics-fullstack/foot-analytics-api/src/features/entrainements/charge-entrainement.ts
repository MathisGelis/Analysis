// Charge d'entrainement en UA-RPE (methode session-RPE de Foster) : duree (min) x RPE (1-10), modulee par un facteur TYPE de seance (0.6 a 1.0, 0.85 par defaut)
// et un facteur ESPACE (0.85 a 1.1) qui estiment la charge externe (pas de GPS). Le RPE capture deja l'internal load : facteurs conservateurs.
// Reference : match officiel 90' RPE7 ~ 600-700 UA-RPE.
const FACTEURS_TYPE: Record<string, number> = {
  Physique: 1.0, // course/sprint, RPE fidele a la charge
  "Pre-match": 1.0, // intensite match, validee
  Tactique: 0.95, // mouvements explosifs parfois sous-perçus
  Technique: 0.85, // moins de course continue
  Activation: 0.7, // duree active << duree de seance
  Recup: 0.6, // intensite tres faible
};

// Facteur ESPACE selon le TYPE : Physique / Pre-match, le grand terrain (LSG) genere plus de HSR et de sprints ; Tactique / Technique, l'espace reduit
// (SSG) genere plus d'accelerations/decelerations. Effet modere : le RPE varie peu entre formats.
function facteurEspace(type?: string, espace?: string): number {
  if (!espace) return 1.0;
  const isPhysique = type === "Physique" || type === "Pre-match";
  const matricePhysique: Record<string, number> = {
    terrain_entier: 1.1, // sprints longs, HSR maximale
    demi_terrain: 1.0, // reference
    quart_terrain: 0.95,
    espace_reduit: 0.9, // limite par la place
    salle: 0.85, // pas de sprint linéaire long
    autre: 1.0,
  };
  const matriceTechnicoTactique: Record<string, number> = {
    terrain_entier: 0.95, // moins d'acc/dec, plus de placement
    demi_terrain: 1.0, // reference
    quart_terrain: 1.05,
    espace_reduit: 1.1, // densite duels & changement direction
    salle: 0.95,
    autre: 1.0,
  };
  const matrice = isPhysique ? matricePhysique : matriceTechnicoTactique;
  return matrice[espace] ?? 1.0;
}

export function calcCharge(dureeMin?: number, intensite?: number, type?: string, espace?: string): number {
  if (!dureeMin || !intensite) return 0;
  const base = dureeMin * intensite; // Foster pur
  const fType: number = (type && FACTEURS_TYPE[type]) || 0.85;
  const fEspace = facteurEspace(type, espace);
  return +(base * fType * fEspace).toFixed(1);
}
