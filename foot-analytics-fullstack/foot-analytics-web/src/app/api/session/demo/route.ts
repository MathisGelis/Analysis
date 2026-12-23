// src/app/api/session/demo/route.ts
//
// Club de demonstration : change de role (referent, educateur) sans mot de passe. N'existe que sur le site de demonstration, et l'API ne
// l'accorde qu'a une session deja ouverte sur le club fictif. La selection club / equipe / saison repart de zero, comme a la connexion.

import { NextRequest, NextResponse } from "next/server";

import { appelApi, COOKIES_SELECTION, jetonDeRequete, origineEtrangere, poserJetons } from "@/features/auth/lib/session-serveur";
import { modeDemo } from "@/features/club-demo/lib/mode";

export async function POST(req: NextRequest) {
  if (!modeDemo()) return NextResponse.json({ message: "Introuvable" }, { status: 404 });
  if (origineEtrangere(req)) return NextResponse.json({ message: "Requête d'un autre site refusée." }, { status: 403 });
  const { jeton } = await jetonDeRequete(req);
  if (!jeton) return NextResponse.json({ message: "Session expirée : reconnecte-toi." }, { status: 401 });
  const corps = await req.json().catch(() => ({}));
  const r = await appelApi("/demo/role", { corps: { role: String(corps.role ?? "") }, jeton, depuis: req.headers });
  if (!r.ok) return NextResponse.json({ message: r.corps?.message ?? "Changement impossible" }, { status: r.statut });
  const res = NextResponse.json({ ok: true });
  for (const nom of COOKIES_SELECTION) res.cookies.delete(nom);
  poserJetons(res.cookies, r.corps);
  return res;
}
