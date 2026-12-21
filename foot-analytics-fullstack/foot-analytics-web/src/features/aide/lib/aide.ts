// src/features/aide/lib/aide.ts
//
// Contenu de l'aide (FAQ et tutoriels), tenu comme des donnees : un seul endroit a mettre a jour quand une fonction change.
// La page /aide et ses tests le lisent. Pas de donnee personnelle ici : les exemples restent generiques.

export interface EntreeAide {
  id: string;
  theme: string;
  question: string;
  /** Reponse courte, en langage simple. */
  reponse: string;
  /** Pas a pas (facultatif). */
  etapes?: string[];
  /** Capture d'ecran (public/aide), prise sur les donnees de demonstration fictives : jamais de vraies personnes. */
  image?: { src: string; alt: string };
  /** Page de l'application ou de la documentation liee (facultatif). */
  lien?: { href: string; libelle: string };
}

export const THEMES = ["Données", "Mon équipe", "Match", "Comptes", "Données personnelles"] as const;

export const AIDE: readonly EntreeAide[] = [
  {
    id: "importer-feuille",
    theme: "Données",
    question: "Comment importer une feuille de match ?",
    reponse: "Les feuilles de match officielles (FMI, au format PDF) alimentent les matchs, les effectifs et le classement.",
    etapes: [
      "Ouvrez « Import feuilles FMI » dans le menu, section Données.",
      "Glissez un ou plusieurs PDF, ou choisissez un dossier entier.",
      "Attendez le message « Importé » : les effectifs et le classement se recalculent ensuite tout seuls.",
      "Réimporter la même feuille met le match à jour, sans le doubler.",
    ],
    image: { src: "/aide/import.png", alt: "Page d'import : deux zones pour déposer des feuilles PDF ou un dossier entier" },
    lien: { href: "/import", libelle: "Ouvrir l'import" },
  },
  {
    id: "equipe-saison",
    theme: "Mon équipe",
    question: "Comment choisir mon équipe et la saison ?",
    reponse:
      "Le sélecteur en bas du menu change l'équipe et la saison affichées partout. Sur une saison passée, les pages de préparation du prochain match (calendrier, entraînements, tactique, rapport pré-match) sont fermées : elles n'ont de sens que pour la saison en cours ou à venir.",
  },
  {
    id: "lire-scores",
    theme: "Données",
    question: "Comment lire les scores (fatigue, note, prédictions) ?",
    reponse:
      "Les chiffres calculés par l'application sont des aides, jamais une vérité : une décision est toujours prise par un humain. La pastille à côté de chaque chiffre dit s'il est officiel (feuille de match), saisi par le staff ou estimé. Le bouton « i » explique le calcul et ses limites.",
    lien: { href: "/transparence-scores", libelle: "Comment les scores sont calculés" },
  },
  {
    id: "declarer-blessure",
    theme: "Mon équipe",
    question: "Comment déclarer une blessure ?",
    reponse:
      "On enregistre seulement la disponibilité du joueur : la zone du corps, les dates et le statut. Aucun diagnostic ni commentaire médical : ils n'ont pas leur place dans l'outil.",
    etapes: [
      "Ouvrez « Médical » dans le menu, section Mon équipe.",
      "Choisissez le joueur puis « Ajouter une blessure ».",
      "Indiquez la zone, la date de début, la date de fin prévue et le statut.",
      "Les éducateurs de l'équipe et les référents du club la voient ; les autres clubs ne la voient pas.",
    ],
    image: { src: "/aide/medical.png", alt: "Page Médical : résumé de la saison et bouton Ajouter pour déclarer une blessure" },
    lien: { href: "/medical", libelle: "Ouvrir le médical" },
  },
  {
    id: "saisie-direct",
    theme: "Match",
    question: "Comment saisir un match en direct, et faire aider quelqu'un ?",
    reponse:
      "Depuis la fiche du match, le bouton « Direct » prépare le onze, puis suit le match, puis ouvre l'après-match. Pour déléguer la saisie à une personne sans compte (un parent, un autre éducateur), invitez-la : elle reçoit un lien à usage unique qui ne donne accès qu'à la saisie.",
    etapes: [
      "Ouvrez le match dans « Matchs », puis « Direct ».",
      "Pour déléguer : « Inviter un saisisseur », puis envoyez-lui le lien créé.",
      "Le lien ne sert qu'une fois et ne montre rien d'autre de l'application.",
    ],
    image: { src: "/aide/match.png", alt: "Fiche d'un match avec le bouton Direct en haut à droite" },
    lien: { href: "/matchs", libelle: "Ouvrir les matchs" },
  },
  {
    id: "export-prematch",
    theme: "Match",
    question: "Comment exporter un rapport avant-match ?",
    reponse: "Depuis « Rapports », ouvrez le rapport pré-match d'un adversaire : le bouton « Exporter » génère le rapport à télécharger, à projeter ou à imprimer.",
    lien: { href: "/rapports", libelle: "Ouvrir les rapports" },
  },
  {
    id: "comptes-staff",
    theme: "Comptes",
    question: "Comment créer des comptes pour mes éducateurs ?",
    reponse:
      "C'est le rôle du référent du club. Le lien « Mes éducateurs » en bas du menu permet de créer les comptes et de choisir l'équipe de chaque éducateur. Un éducateur ne voit que les équipes qui lui sont attribuées.",
    image: { src: "/aide/comptes.png", alt: "Page des comptes utilisateurs avec le bouton Nouveau compte" },
    lien: { href: "/admin/utilisateurs", libelle: "Gérer les comptes" },
  },
  {
    id: "qui-voit-quoi",
    theme: "Données personnelles",
    question: "Qui voit quoi entre les clubs ?",
    reponse:
      "Votre club voit tout de son effectif. Les autres clubs ne voient que ce qui vient des feuilles de match officielles, publiques dans la compétition : jamais le médical, la fatigue ou la charge d'un joueur. Pour un joueur de moins de 15 ans d'un autre club, seuls le prénom et l'initiale du nom sont affichés.",
    lien: { href: "/joueurs-et-parents", libelle: "Joueurs et parents" },
  },
  {
    id: "droits-et-erreurs",
    theme: "Données personnelles",
    question: "Un joueur ou un parent demande ce que nous savons de lui : que faire ?",
    reponse:
      "Toute personne peut demander à voir, corriger ou effacer ses données. Orientez-la vers la page « Joueurs et parents » et la politique de confidentialité, qui disent comment écrire. Si une information d'une fiche est fausse, utilisez « Signaler une erreur » sur la fiche du joueur : choisissez une catégorie, sans texte libre.",
    lien: { href: "/confidentialite", libelle: "Politique de confidentialité" },
  },
];

const sansAccents = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Entrees dont la question, la reponse ou les etapes contiennent tous les mots cherches (accents et casse ignores). */
export function chercherAide(requete: string, entrees: readonly EntreeAide[] = AIDE): EntreeAide[] {
  const mots = sansAccents(requete).split(/\s+/).filter(Boolean);
  if (!mots.length) return [...entrees];
  return entrees.filter((e) => {
    const texte = sansAccents([e.question, e.reponse, e.theme, ...(e.etapes ?? [])].join(" "));
    return mots.every((m) => texte.includes(m));
  });
}
