"use client";

// src/features/direct/components/Tableau.tsx
//
// Le tableau de marque : le score, le chrono (qu'on touche pour le recaler), et les boutons qui pilotent la rencontre.

import { useState } from "react";
import { Minus, Pause, Play, Plus } from "lucide-react";

import { ClubBadge } from "@/features/clubs/components/ClubBadge";
import { useClub } from "@/features/clubs/lib/clubs-context";
import { Modal } from "@/shared/ui/Modal";

import { libellePeriode } from "../lib/chrono";
import type { ActionChrono, ChronoDirect } from "../lib/direct-types";

export function Tableau({
  nomNous, nomEux, clubNous, clubEux, scoreNous, scoreEux, chrono, affichage, minute, occupe, cloture, onAction, chronoPermis = true,
}: {
  nomNous: string; nomEux: string; clubNous: string; clubEux: string; scoreNous: number; scoreEux: number; chrono: ChronoDirect; affichage: string; minute: number;
  occupe: boolean; cloture: boolean; onAction: (a: ActionChrono, minute?: number) => void;
  /** false : l'invite ne pilote pas le chrono (il le lit seulement). */
  chronoPermis?: boolean;
}) {
  const [recalage, setRecalage] = useState<number | null>(null);
  const { statut, periode } = chrono;
  const enJeu = statut === "en_cours" || statut === "pause";
  const bouton = (a: ActionChrono, libelle: string, primaire = false) => (
    <button type="button" disabled={occupe || cloture} onClick={() => onAction(a)} className={`btn !h-11 ${primaire ? "btn-primary" : ""}`}>{libelle}</button>
  );

  return (
    <section className="panel p-4" aria-label="Tableau de marque">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
        <Equipe clubId={clubNous} nom={nomNous} role="Nous" />
        <div className="whitespace-nowrap font-display text-[48px] font-bold leading-none tabular-nums text-ink sm:text-[56px]" aria-label={`Score : ${scoreNous} à ${scoreEux}`}>
          {scoreNous}<span className="mx-2 text-faint sm:mx-3">–</span>{scoreEux}
        </div>
        <Equipe clubId={clubEux} nom={nomEux} role="Adversaire" droite />
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
        <button type="button" disabled={statut === "avant" || cloture || !chronoPermis} onClick={() => setRecalage(minute)}
          className="rounded-lg text-left disabled:cursor-default" aria-label={`Chrono ${affichage}. Recaler la minute`}>
          <span className="block font-display text-3xl font-bold leading-none tabular-nums text-ink">{affichage}</span>
          <span className="mt-1 block text-xs text-muted">{libellePeriode(chrono)}</span>
        </button>
        <div className="flex flex-wrap justify-end gap-2">
          {!chronoPermis && statut === "avant" && <span className="text-sm text-muted">En attente du coup d&apos;envoi</span>}
          {chronoPermis && statut === "avant" && bouton("demarrer", "Coup d'envoi", true)}
          {chronoPermis && statut === "en_cours" && (
            <button type="button" disabled={occupe || cloture} onClick={() => onAction("pause")} className="btn !h-11"><Pause size={15} aria-hidden /> Pause</button>
          )}
          {chronoPermis && statut === "pause" && (
            <button type="button" disabled={occupe || cloture} onClick={() => onAction("reprendre")} className="btn btn-primary !h-11"><Play size={15} aria-hidden /> Reprendre</button>
          )}
          {chronoPermis && enJeu && periode === 1 && bouton("mi_temps", "Mi-temps")}
          {chronoPermis && statut === "mi_temps" && bouton("deuxieme_periode", "2e période", true)}
          {chronoPermis && enJeu && periode === 2 && bouton("fin", "Fin du match")}
        </div>
      </div>

      {recalage !== null && (
        <Modal open onClose={() => setRecalage(null)} maxWidth="max-w-xs" titre="Recaler le chrono">
          <div className="space-y-4">
            <h2 className="font-display text-lg font-bold text-ink">Recaler le chrono</h2>
            <p className="text-sm text-muted">Le chrono repart de cette minute de match, sans rien changer aux événements déjà saisis.</p>
            <div className="flex items-center justify-center gap-3">
              <button type="button" aria-label="Une minute de moins" className="btn !h-12 !w-12 !p-0" onClick={() => setRecalage(Math.max(0, recalage - 1))}><Minus size={18} aria-hidden /></button>
              <span className="grid h-12 min-w-[5rem] place-items-center rounded-xl border border-line bg-bg font-display text-2xl font-bold tabular-nums">{recalage}&apos;</span>
              <button type="button" aria-label="Une minute de plus" className="btn !h-12 !w-12 !p-0" onClick={() => setRecalage(Math.min(200, recalage + 1))}><Plus size={18} aria-hidden /></button>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => setRecalage(null)}>Annuler</button>
              <button type="button" className="btn btn-primary" onClick={() => { onAction("corriger", recalage); setRecalage(null); }}>Recaler</button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}

/** Un cote du tableau : l'ecusson (si le club est connu : un saisisseur invite n'a pas la liste des clubs), le nom, le role. */
function Equipe({ clubId, nom, role, droite = false }: { clubId: string; nom: string; role: string; droite?: boolean }) {
  const connu = !!useClub(clubId);
  return (
    <div className={`flex min-w-0 items-center gap-3 max-sm:flex-col max-sm:gap-1.5 max-sm:text-center ${droite ? "sm:flex-row-reverse sm:text-right" : ""}`}>
      {connu && <ClubBadge clubId={clubId} size={40} />}
      <div className="min-w-0 max-w-full">
        <div className="font-display text-[15px] font-bold leading-tight text-ink break-words sm:text-[22px]">{nom}</div>
        <div className="mt-0.5 text-[13px] text-muted">{role}</div>
      </div>
    </div>
  );
}
