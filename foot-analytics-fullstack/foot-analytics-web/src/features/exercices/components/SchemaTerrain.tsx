// src/features/exercices/components/SchemaTerrain.tsx
//
// Le terrain d'un exercice dessine en SVG (repere 400 x 260) : joueurs, plots, buts, ballon, fleches... Sert a la fois aux
// vignettes (affichage seul) et a l'editeur (les elements portent alors leur numero, pour la selection et le glissement).

import { forwardRef, useId } from "react";

import { HAUTEUR_TERRAIN, LARGEUR_TERRAIN, type ElementSchema } from "../lib/exercice-types";
import { hexJoueur } from "../lib/couleurs";

interface Props {
  elements: readonly ElementSchema[];
  /** Editeur : chaque element est cible (zone de saisie elargie) et peut etre selectionne. */
  editable?: boolean;
  selection?: number | null;
  /** Fleche en cours de trace dans l'editeur (depart fixe, arrivee qui suit le pointeur). */
  trace?: { t: "passe" | "course"; x: number; y: number; x2: number; y2: number } | null;
  className?: string;
  label?: string;
  /** Gestionnaires du pointeur (l'editeur les pose sur le SVG). */
  gestes?: Pick<React.SVGAttributes<SVGSVGElement>, "onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel" | "onContextMenu">;
}

// Terrain vert fonce dans tous les themes : buts blancs, cerceaux jaunes et fleches restent lisibles (le terrain clair du theme jour les noie).
const PELOUSE = "#1F5A3A";
const LIGNE = "#7FB896";

function Objet({ e }: { e: Exclude<ElementSchema, { t: "passe" | "course" }> }) {
  switch (e.t) {
    case "joueur":
      return <circle r={10} fill={hexJoueur(e.couleur)} stroke={e.couleur === "blanc" ? "#475569" : "#fff"} strokeWidth={2} />;
    case "plot":
      return <path d="M0 -9L8 7L-8 7z" fill="#F59E0B" stroke="#fff" strokeWidth={1.5} />;
    case "jalon":
      return (
        <>
          <rect x={-2} y={-14} width={4} height={24} fill="#F43F5E" stroke="#fff" strokeWidth={1} />
          <rect x={-2} y={-14} width={4} height={8} fill="#fff" />
          <ellipse cx={0} cy={10} rx={6} ry={2.5} fill="#fff" />
        </>
      );
    case "cerceau":
      return <circle r={9} fill="none" stroke="#FDE047" strokeWidth={3.5} />;
    case "mannequin":
      return (
        <>
          <rect x={-6} y={-3} width={12} height={15} rx={4} fill="#E5E7EB" stroke="#475569" strokeWidth={1.5} />
          <circle cy={-9} r={5} fill="#E5E7EB" stroke="#475569" strokeWidth={1.5} />
        </>
      );
    case "but":
      return (
        <>
          <rect x={-24} y={-6} width={48} height={12} rx={2} fill="rgba(255,255,255,.16)" stroke="#fff" strokeWidth={2.5} />
          {[-16, -8, 0, 8, 16].map((n) => <line key={n} x1={n} y1={-6} x2={n} y2={6} stroke="rgba(255,255,255,.5)" strokeWidth={1} />)}
        </>
      );
    case "minibut":
      return <rect x={-13} y={-4.5} width={26} height={9} rx={2} fill="rgba(255,255,255,.16)" stroke="#fff" strokeWidth={2} />;
    case "echelle":
      return (
        <>
          <rect x={-26} y={-6} width={52} height={12} fill="none" stroke="#FDE047" strokeWidth={2} />
          {[-18, -9, 0, 9, 18].map((n) => <line key={n} x1={n} y1={-6} x2={n} y2={6} stroke="#FDE047" strokeWidth={1.5} />)}
        </>
      );
    case "ballon":
      return (
        <>
          <circle r={5.5} fill="#fff" stroke="#111" strokeWidth={1.5} />
          <circle r={1.8} fill="#111" />
        </>
      );
  }
}

export const SchemaTerrain = forwardRef<SVGSVGElement, Props>(function SchemaTerrain(
  { elements, editable = false, selection = null, trace = null, className, label, gestes }, ref,
) {
  const uid = useId().replace(/:/g, "");
  const fleches = elements.map((e, i) => ({ e, i })).filter((x): x is { e: Extract<ElementSchema, { t: "passe" | "course" }>; i: number } => x.e.t === "passe" || x.e.t === "course");
  const objets = elements.map((e, i) => ({ e, i })).filter((x): x is { e: Exclude<ElementSchema, { t: "passe" | "course" }>; i: number } => x.e.t !== "passe" && x.e.t !== "course");

  const ligne = (f: { t: "passe" | "course"; x: number; y: number; x2: number; y2: number }, cle: string, extra?: { opacity?: number }) => (
    <line
      key={cle} x1={f.x} y1={f.y} x2={f.x2} y2={f.y2} stroke={f.t === "passe" ? "#FFFFFF" : "#FFE08A"} strokeWidth={2.5}
      strokeDasharray={f.t === "passe" ? "6 5" : undefined} markerEnd={`url(#${uid}${f.t === "passe" ? "p" : "c"})`} opacity={extra?.opacity}
    />
  );

  return (
    <svg
      ref={ref} viewBox={`0 0 ${LARGEUR_TERRAIN} ${HAUTEUR_TERRAIN}`} className={className}
      role="img" aria-label={label ?? "Schéma de l'exercice"} style={editable ? { touchAction: "none", userSelect: "none" } : undefined} {...gestes}
    >
      <defs>
        <marker id={`${uid}p`} viewBox="0 0 10 10" refX={8} refY={5} markerWidth={6} markerHeight={6} orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#FFFFFF" /></marker>
        <marker id={`${uid}c`} viewBox="0 0 10 10" refX={8} refY={5} markerWidth={6} markerHeight={6} orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#FFE08A" /></marker>
      </defs>
      <rect width={LARGEUR_TERRAIN} height={HAUTEUR_TERRAIN} fill={PELOUSE} />
      {[0, 2, 4, 6].map((i) => <rect key={i} x={i * 50} width={50} height={HAUTEUR_TERRAIN} fill="rgba(255,255,255,.035)" />)}
      <rect x={10} y={10} width={380} height={240} fill="none" stroke={LIGNE} strokeWidth={2} />
      <line x1={200} y1={10} x2={200} y2={250} stroke={LIGNE} strokeWidth={2} />
      <circle cx={200} cy={130} r={30} fill="none" stroke={LIGNE} strokeWidth={2} />

      {fleches.map(({ e, i }) => (
        <g key={i} data-i={editable ? i : undefined} style={editable ? { cursor: "grab" } : undefined}>
          {editable && <line x1={e.x} y1={e.y} x2={e.x2} y2={e.y2} stroke="transparent" strokeWidth={16} />}
          {ligne(e, `f${i}`)}
          {selection === i && <line x1={e.x} y1={e.y} x2={e.x2} y2={e.y2} stroke="#38BDF8" strokeWidth={5} opacity={0.35} />}
        </g>
      ))}
      {objets.map(({ e, i }) => (
        <g key={i} data-i={editable ? i : undefined} style={editable ? { cursor: "grab" } : undefined}>
          <g transform={`translate(${e.x} ${e.y})${"angle" in e ? ` rotate(${e.angle})` : ""}`}>
            {editable && <circle r={e.t === "but" || e.t === "echelle" ? 26 : 14} fill="transparent" />}
            <Objet e={e} />
          </g>
          {selection === i && <circle cx={e.x} cy={e.y} r={17} fill="none" stroke="#38BDF8" strokeWidth={2} strokeDasharray="4 3" />}
        </g>
      ))}
      {trace && ligne(trace, "trace", { opacity: 0.8 })}
    </svg>
  );
});
