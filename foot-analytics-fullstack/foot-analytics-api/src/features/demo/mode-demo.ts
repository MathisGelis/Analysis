// src/features/demo/mode-demo.ts
//
// MODE_DEMO=true : l'API sert un club fictif, a montrer en rendez-vous. Elle travaille alors UNIQUEMENT sur une base en memoire (voir
// database.module.ts) : elle ne peut ni lire ni vider une vraie base. Sans ce mode, le module de demonstration n'est pas charge et ses
// routes n'existent pas.

type Env = Record<string, string | undefined>;

export const modeDemo = (env: Env = process.env): boolean => env.MODE_DEMO === "true";

const MOT_DE_PASSE_MIN = 12;

/** Refuse de demarrer sur une configuration qui melange la demonstration et le vrai site (variable posee sur le mauvais service). */
export function verifierModeDemo(env: Env = process.env): void {
  if (!modeDemo(env)) return;
  if (env.DATABASE_URL?.trim() || env.DB_TYPE === "postgres")
    throw new Error(
      "MODE_DEMO avec une vraie base configuree : retire MODE_DEMO de ce service, ou DATABASE_URL et DB_TYPE du service de demonstration.",
    );
  const mdp = env.DEMO_MOT_DE_PASSE?.trim();
  if (mdp && mdp.length < MOT_DE_PASSE_MIN)
    throw new Error(`DEMO_MOT_DE_PASSE : ${MOT_DE_PASSE_MIN} caracteres au moins (les identifiants de demonstration sont publics).`);
}

/** Les clubs inventes ont un numero d'affiliation reserve. Une vraie feuille n'entre jamais ici : tout le monde y verrait ses joueurs. */
export const PREFIXE_CLUB_FICTIF = "9990";
export const feuilleFictive = (f: { club_recevant_id?: string | null; club_visiteur_id?: string | null } | null | undefined): boolean =>
  [f?.club_recevant_id, f?.club_visiteur_id].every((n) => !!n?.startsWith(PREFIXE_CLUB_FICTIF));
