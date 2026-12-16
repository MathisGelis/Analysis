"use client";
// src/features/exercices/components/MatchCarte.tsx
//
// Le jour de match. Replie : l'adversaire et l'etat de la preparation. Deplie (match a venir) : les constats du rapport
// pre-match et, pour chacun, les exercices de la bibliotheque qui y repondent, a ajouter a une seance de la semaine.

import { useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import Link from "next/link";

import { Select } from "@/shared/ui/Select";

import type { ConstatMatch } from "../lib/constats-match";
import { exercicesPourConstat } from "../lib/constats-match";
import type { Exercice } from "../lib/exercice-types";
import { JOURS_LONGS, numeroDuJour, type SeancePlanifiee } from "../lib/semaine";

export interface MatchSemaine {
  id: string;
  date: string;
  heure: string | null;
  adversaire: string;
  domicile: boolean;
  joue: boolean;
  /** « 2-1 », de notre point de vue, quand le match est joue. */
  score: string | null;
  rang: number | null;
}

interface Props {
  match: MatchSemaine;
  jourIndex: number;
  constats: ConstatMatch[];
  exercices: readonly Exercice[];
  seances: readonly SeancePlanifiee[];
  ouvert: boolean;
  onBasculer: () => void;
  /** Exercices deja ajoutes a une seance depuis ce match : exerciceId -> seanceId. */
  ajoutes: Readonly<Record<string, string>>;
  onAjouter: (seanceId: string, exercice: Exercice) => void;
}

export function MatchCarte({ match, jourIndex, constats, exercices, seances, ouvert, onBasculer, ajoutes, onAjouter }: Props) {
  const [cible, setCible] = useState<string>("");
  const cibleEffective = seances.find((s) => s.id === cible)?.id ?? seances[0]?.id ?? "";
  const nAjoutes = Object.keys(ajoutes).length;
  const titre = match.joue ? `Match contre ${match.adversaire}` : `Préparer le match contre ${match.adversaire}`;
  const lieu = match.domicile ? "à domicile" : "à l'extérieur";

  return (
    <article className="panel space-y-3 border-amber p-4" data-testid="carte-match" aria-label={titre}>
      <button type="button" onClick={onBasculer} aria-expanded={ouvert} className="grid w-full gap-2 rounded-lg text-left focus-visible:outline-2 focus-visible:outline-offset-4">
        <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className={`grid h-6 w-6 place-items-center rounded-md border border-line bg-panel2 text-muted transition ${ouvert ? "rotate-90" : ""}`} aria-hidden><ChevronRight size={13} /></span>
            <span className="font-display text-base font-bold text-ink">{titre}</span>
            <span className="badge badge-amber">Match</span>
          </span>
          <span className="font-mono text-sm text-muted">{match.heure ? `${match.heure} · ` : ""}{lieu}</span>
        </span>
        {!ouvert && (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            {match.rang && <span>{match.adversaire} : <b className="text-ink">{match.rang}e</b> du classement</span>}
            {match.joue && match.score && <span>Score : <b className="text-ink">{match.score}</b></span>}
            {!match.joue && constats.length > 0 && <span className={`rounded-full px-2.5 py-0.5 font-semibold ${nAjoutes === constats.length ? "bg-win/15 text-win" : "bg-amber/15 text-amber"}`}>{nAjoutes} exercice{nAjoutes > 1 ? "s" : ""} ajouté{nAjoutes > 1 ? "s" : ""} aux séances</span>}
            {!match.joue && constats.length === 0 && <span>Pas encore assez de matchs analysés pour proposer des constats.</span>}
          </span>
        )}
      </button>

      {ouvert && (
        <div className="space-y-3">
          {match.joue ? (
            <p className="text-sm text-muted">Match joué{match.score ? ` : ${match.score}` : ""}. <Link href={`/matchs/${match.id}`} className="font-semibold text-accent underline">Ouvrir la feuille de match</Link></p>
          ) : (
            <>
              <p className="text-sm text-muted">{match.rang ? `${match.adversaire} est ${match.rang}e du classement, ` : ""}{lieu}. Ce que disent les rapports sur le match, et les exercices qui y répondent :</p>
              {constats.length === 0 ? (
                <p className="rounded-xl border border-line bg-panel2 p-3 text-sm text-muted">Il faut davantage de matchs analysés pour proposer des constats. En attendant, ajoute les exercices de ton choix depuis chaque séance.</p>
              ) : (
                <>
                  {seances.length === 0 ? (
                    <p role="status" className="rounded-xl border-l-2 border-amber bg-panel2 p-3 text-sm text-muted">Planifie d'abord une séance cette semaine pour y ajouter des exercices.</p>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-faint">Ajouter à</span>
                      <Select
                        valeur={cibleEffective} onChange={setCible} ariaLabel="Séance où ajouter l'exercice" className="select-fm min-w-0 flex-1"
                        options={seances.map((s) => ({ valeur: s.id, libelle: `${JOURS_LONGS[(new Date(`${s.date}T00:00:00Z`).getUTCDay() + 6) % 7]} ${numeroDuJour(s.date)}` }))}
                      />
                    </div>
                  )}
                  <ul className="space-y-2">
                    {constats.map((c) => (
                      <li key={c.id} className="space-y-2 rounded-xl border border-line bg-panel2 p-3" data-testid="constat-match">
                        <div>
                          <div className="text-sm font-semibold text-ink">{c.titre}</div>
                          <div className="text-xs text-muted">{c.detail}</div>
                          <div className="text-[11px] text-faint">{c.source === "adversaire" ? "Rapport pré-match, adversaire" : "Rapport d'équipe, nous"}</div>
                        </div>
                        <ul className="space-y-1.5">
                          {exercicesPourConstat(c, exercices).map((e) => {
                            const deja = ajoutes[e.id];
                            return (
                              <li key={e.id} className="flex items-center justify-between gap-2">
                                <span className="min-w-0 truncate text-sm text-ink">{e.nom} <span className="text-xs text-faint">· {e.dureeMin} min</span></span>
                                <button type="button" className="btn !min-h-8 !px-3 text-xs" disabled={!!deja || seances.length === 0} onClick={() => onAjouter(cibleEffective, e)}>
                                  {deja ? "Ajouté" : <><Plus size={12} /> Ajouter</>}
                                </button>
                              </li>
                            );
                          })}
                          {exercicesPourConstat(c, exercices).length === 0 && <li className="text-xs text-faint">Aucun exercice de la bibliothèque ne porte sur ces thèmes : crées-en un.</li>}
                        </ul>
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-faint">Les suggestions suivent des règles simples : un constat est relié aux thèmes d'exercice qui y répondent. Tu restes libre du choix.</p>
                </>
              )}
            </>
          )}
        </div>
      )}
    </article>
  );
}
