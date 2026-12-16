// Competition HORS CHAMPIONNAT (coupe, challenge, tournoi, trophee, amical) : ni poule ni classement, mais l'import des feuilles cree
// une equipe par competition ("Seniors Coupe...", meme categorie que la poule). Ces matchs ne comptent jamais au classement
// et une coupe ne se reconduit pas d'une saison a l'autre.

/** Le libelle d'une competition (ou le nom d'une equipe) designe-t-il une coupe, un challenge, un tournoi ou des amicaux ? */
export const estCompetitionHorsChampionnat = (libelle: string | null | undefined): boolean =>
  /\b(coupe|challenge|amical|amicaux|tournoi|trophee)\b/i.test(libelle ?? "");
