// src/app/api/session/activation/route.ts
//
// Lien d'activation d'un compte. Sans mot de passe : dit a qui est le lien. Avec : le consomme et ouvre la session, dont les jetons vont
// dans les cookies HttpOnly (jamais a la page).

import { NextRequest, NextResponse } from "next/server";

import { appelApi, COOKIES_SELECTION, origineEtrangere, poserJetons } from "@/features/auth/lib/session-serveur";

export async function POST(req: NextRequest) {
  if (origineEtrangere(req)) return NextResponse.json({ message: "Requête d'un autre site refusée." }, { status: 403 });
  const corps = await req.json().catch(() => ({}));
  const jeton = String(corps.jeton ?? "");
  const lecture = corps.password === undefined;
  const r = await appelApi(lecture ? "/auth/activation/lire" : "/auth/activation", {
    corps: lecture ? { jeton } : { jeton, password: String(corps.password) },
    depuis: req.headers,
  });
  if (!r.ok) return NextResponse.json(r.corps ?? { message: "Lien illisible" }, { status: r.statut });
  if (lecture) return NextResponse.json({ prenom: r.corps.prenom, login: r.corps.login });
  const res = NextResponse.json({ ok: true });
  for (const nom of COOKIES_SELECTION) res.cookies.delete(nom);
  poserJetons(res.cookies, r.corps);
  return res;
}
