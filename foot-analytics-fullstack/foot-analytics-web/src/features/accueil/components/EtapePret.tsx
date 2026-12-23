"use client";
// src/features/accueil/components/EtapePret.tsx
//
// Etape 5 : ce que les feuilles ont donne, et ce qui peut attendre.

import Link from "next/link";
import { useEffect, useState } from "react";

import { api } from "@/shared/lib/api";

import { EnTete, Pied, type PropsEtape } from "./AccueilClub";

const PLUS_TARD = [
  { titre: "Relier le calendrier de la FFF", texte: "Les prochains matchs s'ajoutent seuls", href: "/calendrier" },
  { titre: "Choisir le système de jeu", texte: "Il prépare la composition et le rapport d'avant-match", href: "/tactique" },
  { titre: "Informer les joueurs et les parents", texte: "Une page prête à partager explique ce que l'application garde", href: "/joueurs-et-parents" },
];

export function EtapePret({ etat, precedente }: PropsEtape) {
  const suivies = etat.equipes.filter((e) => e.suivie);
  const [acces, setAcces] = useState<number | null>(null);
  useEffect(() => { api.utilisateurs().then((l) => setAcces(l.length + 1)).catch(() => undefined); }, []);
  const somme = (cle: "feuilles" | "joueurs") => suivies.reduce((n, e) => n + e[cle], 0);
  const chiffres: [number | null, string][] = [
    [somme("feuilles"), "matchs"], [suivies.length, suivies.length > 1 ? "équipes suivies" : "équipe suivie"],
    [somme("joueurs"), "joueurs"], [acces, "accès au club"],
  ];

  return (
    <>
      <EnTete titre={`${etat.club?.nom ?? "Votre club"} est prêt`}>Tout ce qui suit vient de vos feuilles, sans aucune saisie</EnTete>
      <dl className="grid grid-cols-2 border-y border-line sm:grid-cols-4">
        {chiffres.map(([n, libelle], i) => (
          <div key={i} className="flex flex-col-reverse py-4 pr-4">
            <dt className="text-muted">{libelle}</dt><dd className="font-display text-[44px] font-semibold leading-none tabular-nums text-ink">{n ?? "–"}</dd>
          </div>
        ))}
      </dl>
      <h2 className="mt-8 font-display text-xl font-semibold text-ink">À faire quand vous aurez le temps</h2>
      <ul className="mt-1">
        {PLUS_TARD.map((x) => (
          <li key={x.href} className="border-b border-line last:border-0">
            <Link href={x.href} className="flex items-center justify-between gap-4 py-3.5 hover:text-ink">
              <span><b className="block font-medium text-ink">{x.titre}</b><span className="text-sm text-muted">{x.texte}</span></span>
              <span className="shrink-0 text-accent underline underline-offset-4" aria-hidden="true">Ouvrir</span>
            </Link>
          </li>
        ))}
      </ul>
      {/* Rechargement complet : le tableau de bord et le menu relisent la session et le club. */}
      <Pied retour={precedente} suite={() => window.location.assign("/")} libelle="Ouvrir mon tableau de bord" />
    </>
  );
}
