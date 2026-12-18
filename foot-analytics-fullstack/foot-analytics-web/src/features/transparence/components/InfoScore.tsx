// src/features/transparence/components/InfoScore.tsx
"use client";

// Bouton « i » a cote d'un chiffre calcule : ouvre une fenetre qui explique ce qu'il veut dire, comment il est calcule
// et ses limites (texte du registre lib/scores.ts).

import Link from "next/link";
import { useState } from "react";
import { Info } from "lucide-react";

import { Modal } from "@/shared/ui/Modal";

import { scoreParId } from "../lib/scores";
import { ProvenanceBadge } from "./ProvenanceBadge";

export function InfoScore({ id, className = "" }: { id: string; className?: string }) {
  const [ouvert, setOuvert] = useState(false);
  const s = scoreParId(id);
  return (
    <>
      <button
        type="button"
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOuvert(true); }}
        aria-label={`Comment est calculé : ${s.libelle}`}
        title={`Comment est calculé : ${s.libelle}`}
        data-testid={`info-score-${s.id}`}
        className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-faint hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${className}`}
      >
        <Info size={13} aria-hidden />
      </button>
      <Modal open={ouvert} onClose={() => setOuvert(false)} titre={s.libelle} maxWidth="max-w-md">
        <div className="space-y-3 text-sm leading-relaxed text-muted" data-testid="info-score-modal">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-lg font-bold text-ink">{s.libelle}</h2>
            <ProvenanceBadge provenance={s.provenance} />
          </div>
          <p>{s.explication}</p>
          <div><b className="text-ink">Comment il est calculé.</b> {s.methode}</div>
          <div><b className="text-ink">À garder en tête.</b> {s.limites}</div>
          <p className="text-xs text-faint">Estimation statistique : aide à la décision, le choix revient toujours au staff.</p>
          <div className="flex items-center justify-between gap-3 pt-1">
            <Link href="/transparence-scores" className="text-xs text-accent underline underline-offset-2">Tous les scores expliqués</Link>
            <button type="button" className="btn-ghost" onClick={() => setOuvert(false)}>Fermer</button>
          </div>
        </div>
      </Modal>
    </>
  );
}
