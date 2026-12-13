// src/common/competition.ts
//
// Une competition HORS CHAMPIONNAT : coupe, challenge, tournoi, trophee ou match amical. Elle n'a ni poule ni classement, et
// l'import des feuilles de match cree pourtant une equipe par competition : un club a donc, a cote de sa poule, des equipes
// "Seniors Coupe..." de la meme categorie. Une seule regle, partagee par le classement (ces matchs n'y comptent jamais), le
// clonage d'une saison a l'autre (une coupe ne se reconduit pas) et le rattachement des feuilles aux equipes.

/** Le libelle d'une competition (ou le nom d'une equipe) designe-t-il une coupe, un challenge, un tournoi ou des amicaux ? */
export const estCompetitionHorsChampionnat = (libelle: string | null | undefined): boolean =>
  /\b(coupe|challenge|amical|amicaux|tournoi|trophee)\b/i.test(libelle ?? "");
