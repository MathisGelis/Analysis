"use client";
// src/features/exercices/components/Semaine.tsx
//
// La semaine d'entrainement jour par jour : chaque seance (repliee en apercu, depliee en deroule horaire), le jour de match avec
// sa preparation. Chaque changement est enregistre tout de suite ; en cas d'echec, on revient a l'etat precedent.

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";

import { api, messageApi } from "@/shared/lib/api";
import { useFeedback } from "@/shared/lib/feedback-context";

import type { ConstatMatch } from "../lib/constats-match";
import type { Exercice, ReferentielExercices } from "../lib/exercice-types";
import {
  dureeTexte, JOURS_COURTS, joursDeLaSemaine, libelleSemaine, lundiDe, numeroDuJour, resumerSeance, semaineSuivante, type SeancePlanifiee,
} from "../lib/semaine";
import { ChoixExercice } from "./ChoixExercice";
import { MatchCarte, type MatchSemaine } from "./MatchCarte";
import { OngletsEntrainements } from "./OngletsEntrainements";
import { SeanceCarte } from "./SeanceCarte";

interface Props {
  equipe: { id: string; nom: string; libelle: string };
  lundi: string;
  aujourdhui: string;
  seances: SeancePlanifiee[];
  exercices: Exercice[];
  referentiel: ReferentielExercices;
  matchs: MatchSemaine[];
  constats: ConstatMatch[];
  /** Jours d'entrainement habituels de l'equipe (0 = lundi) et leur heure : proposes en un clic. */
  habituel: { jours: number[]; heure: string } | null;
}

const trier = (l: SeancePlanifiee[]) => [...l].sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));

export function Semaine({ equipe, lundi, aujourdhui, seances: initiales, exercices, referentiel, matchs, constats, habituel }: Props) {
  const { notifier, confirmer } = useFeedback();
  const [seances, setSeances] = useState(() => trier(initiales));
  const [ouverts, setOuverts] = useState<Record<string, boolean>>({});
  const [choix, setChoix] = useState<string | null>(null);
  const [ajoutes, setAjoutes] = useState<Record<string, string>>({});
  const [occupe, setOccupe] = useState(false);

  const parId = useMemo(() => new Map(exercices.map((e) => [e.id, e])), [exercices]);
  const jours = useMemo(() => joursDeLaSemaine(lundi), [lundi]);
  const basculer = (cle: string) => setOuverts((o) => ({ ...o, [cle]: !o[cle] }));
  const toutes = [...seances.map((s) => s.id), ...matchs.map((m) => `match:${m.id}`)];
  const toutDeplie = toutes.length > 0 && toutes.every((c) => ouverts[c]);

  const totaux = useMemo(() => {
    let duree = 0, charge = 0;
    for (const s of seances) { const r = resumerSeance(s, parId, referentiel.familles); duree += r.dureeExercices; charge += r.charge; }
    return { duree, charge };
  }, [seances, parId, referentiel]);

  const changer = useCallback(async (id: string, patch: Parameters<typeof api.modifierSeancePlanifiee>[1]) => {
    const avant = seances;
    setSeances((l) => l.map((s) => (s.id === id ? { ...s, ...patch, objectif: patch.objectif !== undefined ? patch.objectif || null : s.objectif } : s)));
    try {
      const maj = await api.modifierSeancePlanifiee(id, patch);
      setSeances((l) => trier(l.map((s) => (s.id === id ? maj : s))));
    } catch (e) {
      setSeances(avant);
      notifier.erreur(messageApi(e, "Modification impossible."));
    }
  }, [seances, notifier]);

  async function planifier(date: string) {
    setOccupe(true);
    try {
      const nouvelle = await api.planifierSeance({ equipeId: equipe.id, date, heure: habituel?.heure ?? "19:30", dureePrevueMin: 90, blocs: [] });
      setSeances((l) => trier([...l, nouvelle]));
      setOuverts((o) => ({ ...o, [nouvelle.id]: true }));
    } catch (e) {
      notifier.erreur(messageApi(e, "Planification impossible."));
    } finally {
      setOccupe(false);
    }
  }

  async function supprimer(s: SeancePlanifiee) {
    if (!(await confirmer({ titre: "Supprimer cette séance ?", message: "Elle disparaît de la semaine. Les exercices restent dans la bibliothèque.", danger: true }))) return;
    try {
      await api.supprimerSeancePlanifiee(s.id);
      setSeances((l) => l.filter((x) => x.id !== s.id));
    } catch (e) {
      notifier.erreur(messageApi(e, "Suppression impossible."));
    }
  }

  const ajouterBloc = (seanceId: string, e: Exercice) => {
    const s = seances.find((x) => x.id === seanceId);
    if (!s) return;
    void changer(seanceId, { blocs: [...s.blocs, { exerciceId: e.id }] });
  };

  const cibleChoix = seances.find((s) => s.id === choix) ?? null;
  const prochain = matchs.find((m) => !m.joue);
  const lundiAujourdhui = lundiDe(aujourdhui);
  const temps = totaux.duree ? dureeTexte(totaux.duree) : "0 min";

  return (
    <div className="space-y-5 fade-up">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="h-section">{equipe.libelle}</div>
          <h1 className="font-display text-2xl font-bold text-ink">Entraînements</h1>
        </div>
      </header>

      <OngletsEntrainements actif="semaine" />

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex items-center gap-2">
          <Link href={`/entrainements/semaine?semaine=${semaineSuivante(lundi, -1)}`} className="btn !min-h-9 !px-2.5" aria-label="Semaine précédente"><ChevronLeft size={15} /></Link>
          <h2 className="font-display text-base font-bold text-ink" data-testid="semaine-libelle">Semaine du {libelleSemaine(lundi)}</h2>
          <Link href={`/entrainements/semaine?semaine=${semaineSuivante(lundi)}`} className="btn !min-h-9 !px-2.5" aria-label="Semaine suivante"><ChevronRight size={15} /></Link>
          {lundi !== lundiAujourdhui && <Link href="/entrainements/semaine" className="btn !min-h-9 !px-3 text-xs">Cette semaine</Link>}
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted">
          <span><b className="font-display text-base text-ink">{seances.length}</b> séance{seances.length > 1 ? "s" : ""}</span>
          <span><b className="font-display text-base text-ink">{matchs.length}</b> match{matchs.length > 1 ? "s" : ""}</span>
          <span><b className="font-display text-base text-ink">{temps}</b> d'exercices</span>
          <span><b className="font-display text-base tabular-nums text-ink">{totaux.charge}</b> UA de charge estimée</span>
          {toutes.length > 0 && (
            <button type="button" className="btn !min-h-8 !px-3 text-xs" onClick={() => setOuverts(Object.fromEntries(toutes.map((c) => [c, !toutDeplie])))}>{toutDeplie ? "Tout replier" : "Tout déplier"}</button>
          )}
        </div>
      </div>

      <p className="max-w-4xl text-xs text-faint">
        Chaque séance a un horaire et une durée prévue. Les exercices se suivent avec leur heure de début ; la barre colorée montre le temps occupé par thème, les hachures le temps encore libre. L'intensité est la difficulté visée par l'exercice.
      </p>

      <div className="space-y-3">
        {jours.map((date, i) => {
          const duJour = seances.filter((s) => s.date === date);
          const matchsDuJour = matchs.filter((m) => m.date === date);
          const habituelJour = habituel?.jours.includes(i) ?? false;
          return (
            <div key={date} className={`grid gap-1 sm:grid-cols-[64px_minmax(0,1fr)] sm:gap-x-4 ${date === aujourdhui ? "[&_[data-jour]]:text-accent" : ""}`} data-testid="jour-semaine">
              <div className="flex items-baseline gap-2 pt-1 sm:block sm:pt-3 sm:text-center" data-jour>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-faint">{JOURS_COURTS[i]}</span>
                <span className="font-display text-lg font-bold sm:block sm:text-2xl">{numeroDuJour(date)}</span>
              </div>
              <div className="min-w-0 space-y-2.5">
                {duJour.map((s) => (
                  <SeanceCarte
                    key={s.id} seance={s} jourIndex={i} exercices={parId} familles={referentiel.familles} ouverte={!!ouverts[s.id]}
                    onBasculer={() => basculer(s.id)} onChanger={(p) => void changer(s.id, p)} onAjouter={() => setChoix(s.id)} onSupprimer={() => void supprimer(s)}
                  />
                ))}
                {matchsDuJour.map((m) => (
                  <MatchCarte
                    key={m.id} match={m} jourIndex={i} constats={m.id === prochain?.id ? constats : []} exercices={exercices} seances={seances}
                    ouvert={!!ouverts[`match:${m.id}`]} onBasculer={() => basculer(`match:${m.id}`)} ajoutes={ajoutes}
                    onAjouter={(seanceId, e) => { if (!seanceId) return; ajouterBloc(seanceId, e); setAjoutes((a) => ({ ...a, [e.id]: seanceId })); }}
                  />
                ))}
                {duJour.length === 0 && matchsDuJour.length === 0 && (
                  <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-2xl border border-dashed border-line px-4 py-2 text-sm text-faint">
                    <span>{habituelJour && habituel ? `Entraînement habituel à ${habituel.heure}` : "Pas de séance"}</span>
                    <button type="button" className="btn !min-h-8 !px-3 text-xs" disabled={occupe} onClick={() => void planifier(date)}><Plus size={12} /> Planifier une séance</button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {!prochain && matchs.length === 0 && <p className="text-xs text-faint">Aucun match de l'équipe cette semaine.</p>}

      <ChoixExercice
        open={!!cibleChoix} onClose={() => setChoix(null)} exercices={exercices} familles={referentiel.familles}
        titre={cibleChoix ? `Ajouter à la séance du ${cibleChoix.date.split("-").reverse().slice(0, 2).join("/")}` : "Ajouter un exercice"}
        onChoisir={(e) => { if (cibleChoix) { ajouterBloc(cibleChoix.id, e); setChoix(null); } }}
      />
    </div>
  );
}
