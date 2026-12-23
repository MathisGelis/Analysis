// src/app/api/session/club/route.ts
//
// Accueil d'un nouveau club : le referent designe le sien. Le club est ecrit dans le jeton d'acces : on renouvelle donc les jetons dans la
// foulee, et la selection club / equipe / saison repart de zero.

import { NextRequest, NextResponse } from "next/server";

import {
  appelApi, COOKIE_RAFRAICHISSEMENT, COOKIES_SELECTION, jetonDeRequete, origineEtrangere, poserJetons,
} from "@/features/auth/lib/session-serveur";

export async function POST(req: NextRequest) {
  if (origineEtrangere(req)) return NextResponse.json({ message: "Requête d'un autre site refusée." }, { status: 403 });
  const { jeton, nouveaux } = await jetonDeRequete(req);
  if (!jeton) return NextResponse.json({ message: "Session expirée : reconnecte-toi." }, { status: 401 });
  const corps = await req.json().catch(() => ({}));
  const r = await appelApi("/accueil/club", { corps: { clubId: String(corps.clubId ?? "") }, jeton, depuis: req.headers });
  const res = r.ok ? NextResponse.json(r.corps) : NextResponse.json(r.corps ?? { message: "Choix impossible" }, { status: r.statut });
  if (nouveaux) poserJetons(res.cookies, nouveaux);
  if (!r.ok) return res;
  const refreshToken = nouveaux?.refreshToken ?? req.cookies.get(COOKIE_RAFRAICHISSEMENT)?.value;
  const jetons = await appelApi("/auth/refresh", { corps: { refreshToken }, depuis: req.headers });
  if (jetons.ok) poserJetons(res.cookies, jetons.corps);
  for (const nom of COOKIES_SELECTION) res.cookies.delete(nom);
  return res;
}
