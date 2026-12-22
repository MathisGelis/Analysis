"use client";
// src/features/clubs/components/Maillot.tsx
//
// Le maillot d'un joueur, vu de dos : son numero, son nom sur la version large, la couleur de son club (celle de l'ecusson, voir
// ClubBadge). Le gardien porte une couleur a part, comme sur le terrain.

import { useId } from "react";

import { useClub } from "@/features/clubs/lib/clubs-context";
import { encreSur, identiteClub } from "@/features/clubs/lib/club-identite";

const CORPS = "M70 14C80 27 120 27 130 14L168 28L196 78L164 95L154 78L156 200C120 208 80 208 44 200L46 78L36 95L4 78L32 28Z";
const GARDIEN = "#D9B63A";

export function Maillot({ clubId, numero, nom, gardien = false, taille = 32, className = "" }: {
  clubId?: string | null; numero: number | string | null; nom?: string; gardien?: boolean; taille?: number; className?: string;
}) {
  const club = useClub(clubId ?? "");
  const id = identiteClub(club ?? { id: clubId ?? "" });
  const hexa = gardien ? GARDIEN : id.couleurPerso;
  const fond = hexa ?? `rgb(var(--${club ? id.teinte : "faint"}))`;
  // Les teintes du theme sont claires la nuit et foncees le jour : le fond de page contraste toujours avec elles.
  const encre = hexa ? encreSur(hexa) : "rgb(var(--bg))";
  // Col et bas des manches a la seconde couleur du club ; blancs pour le gardien ou si elle est inconnue.
  const bord = (!gardien && id.couleurSecondaire) || "#FFFFFF";
  const forme = `maillot-${useId().replace(/:/g, "")}`;
  // Nom compose : le premier mot suffit au flocage. La taille s'adapte a la largeur du dos.
  const flocage = nom?.trim().split(/\s+/)[0]?.toUpperCase() ?? "";
  const affiche = numero ?? "–";

  return (
    <svg viewBox="0 0 200 210" width={taille} height={Math.round(taille * 1.05)} role="img" aria-label={numero === null ? "Sans numéro" : `Numéro ${numero}`} className={`shrink-0 ${className}`}>
      <clipPath id={forme}><path d={CORPS} /></clipPath>
      <path d={CORPS} fill={fond} />
      <g clipPath={`url(#${forme})`} fill="#000" opacity="0.12">
        <path d="M0 60L40 95L46 76L26 26ZM200 60L160 95L154 76L174 26Z" />
        <path d="M112 0H212V210H134C148 150 142 80 112 0Z" />
      </g>
      {!gardien && id.couleurSecondaire && (
        <path d="M4 78L36 95M196 78L164 95" clipPath={`url(#${forme})`} stroke={bord} strokeWidth="26" fill="none" />
      )}
      <path d="M70 14C80 27 120 27 130 14L123 11C113 19 87 19 77 11Z" fill={bord} stroke="#000" strokeOpacity="0.2" strokeWidth="1" />
      <path d={CORPS} fill="none" stroke="rgb(var(--ink))" strokeOpacity="0.28" strokeWidth={taille < 60 ? 5 : 2} />
      {flocage && (
        <text x="100" y="66" textAnchor="middle" className="font-display" fontWeight="600" fontSize={Math.min(23, 108 / (flocage.length * 0.58))} fill={encre}>{flocage}</text>
      )}
      <text x="100" y={flocage ? 160 : 150} textAnchor="middle" className="font-display" fontWeight="600" fontSize={flocage ? 100 : 96} fill={encre}>{affiche}</text>
    </svg>
  );
}
