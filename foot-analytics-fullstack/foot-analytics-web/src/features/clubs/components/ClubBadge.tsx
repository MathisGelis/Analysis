"use client";
// src/features/clubs/components/ClubBadge.tsx
//
// Ecusson de club genere (SVG) : initiales du nom, teinte et motif determines
// par l'identifiant du club, couleurs prises sur les variables du theme (suit
// le mode clair / sombre). Un club dont les couleurs sont connues (lues sur
// l'ecusson de ses feuilles de match) a un ecusson plein a ces couleurs.
// Un club inconnu du layout affiche un ecusson neutre "?".

import { useId } from "react";

import { useClub } from "@/features/clubs/lib/clubs-context";
import { contraste, encreSur, identiteClub } from "@/features/clubs/lib/club-identite";
import { getClub } from "@/shared/data/demo";

interface Props {
  clubId: string;
  size?: number;
  className?: string;
}

// Forme de l'ecusson (viewBox 32x32) et ses quatre motifs, decoupes dans la forme.
const ECU = "M16 2 L28 6.5 V16 C28 22.5 22.8 27.6 16 30 C9.2 27.6 4 22.5 4 16 V6.5 Z";
const MOTIFS = [
  null,                                            // 0 : uni
  <rect key="m1" x="0" y="13" width="32" height="6" />,          // 1 : bandeau
  <rect key="m2" x="16" y="0" width="16" height="32" />,         // 2 : ecartele
  <path key="m3" d="M4 8 L16 16 L28 8 V14 L16 22 L4 14 Z" />,   // 3 : chevron
];

export function ClubBadge({ clubId, size = 28, className = "" }: Props) {
  const club = useClub(clubId) ?? getClub(clubId);
  const id = identiteClub(club ?? { id: clubId, nom: "" });
  const inconnu = !club;

  // Couleurs : celles du club (hex) en aplat, ou les variables du theme en teinte legere.
  const { couleurPerso: perso, couleurSecondaire: seconde } = id;
  const teinte = `rgb(var(--${inconnu ? "faint" : id.teinte}))`;
  const encre = perso ? (seconde && contraste(perso, seconde) >= 4.5 ? seconde : encreSur(perso)) : teinte;
  const motif = perso ? null : MOTIFS[id.motif];
  // Un identifiant par instance : un clipPath defini dans un SVG masque (display: none) n'est pas resolu par les autres.
  const clipId = `ecu-${useId().replace(/:/g, "")}`;
  const initiales = inconnu ? "?" : id.initiales;
  const taillePolice = initiales.length >= 3 ? 8.5 : 10.5;

  return (
    <span
      role="img"
      aria-label={club?.nom ?? "Club inconnu"}
      title={club?.nom ?? "Club inconnu"}
      className={`inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 32 32" width={size} height={size} style={{ maxWidth: "100%", height: "auto" }} aria-hidden="true">
        <defs>
          <clipPath id={clipId}><path d={ECU} /></clipPath>
        </defs>
        {/* Fond de l'ecusson + motif decoupe dedans */}
        <path d={ECU} fill={perso ?? "rgb(var(--surface-2))"} />
        {!perso && <path d={ECU} fill={teinte} opacity="0.16" />}
        {motif && (
          <g clipPath={`url(#${clipId})`} fill={teinte} opacity="0.28">{motif}</g>
        )}
        {/* Aux couleurs du club : le bord prend la seconde, et un filet detache l'ecusson du fond de page. */}
        {perso && seconde && <path d={ECU} fill="none" stroke={seconde} strokeWidth="5" clipPath={`url(#${clipId})`} />}
        <path d={ECU} fill="none" stroke={perso ? "rgb(var(--ink))" : teinte} strokeOpacity={perso ? 0.35 : 1} strokeWidth={perso ? 0.8 : 1.5} strokeLinejoin="round" />
        <text
          x="16" y="19.6" textAnchor="middle"
          className="font-display" fontWeight="800"
          fontSize={taillePolice} letterSpacing="0.3" fill={encre}
        >
          {initiales}
        </text>
      </svg>
    </span>
  );
}
