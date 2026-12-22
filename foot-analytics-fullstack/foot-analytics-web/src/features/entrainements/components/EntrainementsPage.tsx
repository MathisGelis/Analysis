// src/features/entrainements/components/EntrainementsPage.tsx
"use client";

// Planning + presences. Effectif filtre sur l'EQUIPE PROPRE selectionnee
// dans la sidebar (pas tout le club). Charge calculee en UA-RPE (methode
// Foster) qui prend en compte duree, intensite, type, ET espace de jeu.

import { useEffect, useMemo, useState } from "react";
import {
  Calendar, ChevronLeft, ChevronRight, Clock, Dumbbell, MapPin, Maximize2,
  Pencil, Plus, Trash2, Users,
} from "lucide-react";

import { api, messageApi } from "@/shared/lib/api";
import { useOwnEquipe } from "@/features/equipes/lib/own-equipe-context";
import { useOwnClubId } from "@/features/equipes/lib/own-club-context";
import { Sparkline } from "@/shared/ui/Charts";
import { useFeedback } from "@/shared/lib/feedback-context";
import { dateVersIso } from "@/features/calendrier/lib/calendrier";
import { OngletsEntrainements } from "@/features/exercices/components/OngletsEntrainements";
import {
  SeanceModal, type JoueurLite, type Seance,
} from "./SeanceModal";
import { libelleEspace, moyennePresence, ordonnerRecentsDabord, SEANCES_PAR_PAGE } from "../lib/seances";
import { BandeChiffres } from "@/shared/ui/BandeChiffres";
import { dateCourteFr } from "@/features/matchs/lib/matchs-equipe";

export default function Entrainements() {
  const { notifier, confirmer } = useFeedback();
  const ownClubId = useOwnClubId();
  const { equipeId: ownEquipeId } = useOwnEquipe();
  const [seances, setSeances] = useState<Seance[]>([]);
  const [equipe, setEquipe] = useState<any | null>(null);
  const [effectif, setEffectif] = useState<JoueurLite[]>([]);
  const [loading, setLoading] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Seance | null>(null);
  const [page, setPage] = useState(1);

  // Charge effectif filtre sur l'equipe propre.
  // - Si equipe propre selectionnee : charge son effectif et ses seances
  // - Sinon : etat vide. On ne fallback PAS sur equipes[0] (qui pourrait
  //   etre une equipe d'une autre saison — mixerait les donnees).
  useEffect(() => {
    // `actif` : un changement d'equipe pendant le chargement ne doit pas laisser la reponse de l'equipe precedente s'afficher.
    let actif = true;
    (async () => {
      setLoading(true);
      setErreur(null);
      try {
        const equipes = await api.equipes(ownClubId);
        let eq: any = null;
        if (ownEquipeId) eq = equipes.find((e: any) => e.id === ownEquipeId) ?? null;
        if (!actif) return;
        setEquipe(eq);
        if (eq) {
          const [eff, seancesData] = await Promise.all([
            api.effectifEquipe(eq.id),
            api.entrainements(eq.id),
          ]);
          // Une presence s'enregistre par identifiant de fiche : un joueur sans fiche ne peut pas etre
          // coche (et, sans identifiant, il partagerait sa case avec tous les autres joueurs sans fiche).
          if (!actif) return;
          setEffectif(eff.filter((j: any) => !!j.id));
          setSeances(seancesData);
        } else {
          setEffectif([]); setSeances([]);
        }
      } catch (e) {
        if (actif) setErreur(messageApi(e, "Impossible de charger les entraînements."));
      } finally {
        if (actif) setLoading(false);
      }
    })();
    return () => { actif = false; };
  }, [ownClubId, ownEquipeId]);

  async function reload() {
    if (!equipe) return;
    setSeances(await api.entrainements(equipe.id));
  }
  async function onDelete(id: string) {
    if (!(await confirmer({ titre: "Supprimer cette séance ?", message: "Sa charge sort du calcul de fatigue des joueurs.", danger: true }))) return;
    try {
      await api.deleteEntrainement(id);
      await reload();
      notifier.succes("Séance supprimée.");
    } catch (e) {
      notifier.erreur("Suppression impossible : " + (e as Error).message);
    }
  }

  const chargeTotale = seances.reduce((s, x) => s + (x.charge ?? 0), 0);
  const chargeMoyenne = seances.length ? Math.round(chargeTotale / seances.length) : 0;
  const presenceMoyenne = moyennePresence(seances);
  const recentes = useMemo(() => ordonnerRecentsDabord(seances, dateVersIso), [seances]);
  const nbPages = Math.max(1, Math.ceil(recentes.length / SEANCES_PAR_PAGE));
  const pageCourante = Math.min(page, nbPages);
  const visibles = recentes.slice(
    (pageCourante - 1) * SEANCES_PAR_PAGE, pageCourante * SEANCES_PAR_PAGE,
  );

  return (
    <div className="space-y-6 fade-up">
      <header className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">Entraînements</h1>
          <p className="mt-1 text-sm text-muted">{equipe ? `${equipe.nom}${equipe.competitionLibelle ? ` · ${equipe.competitionLibelle}` : ""}` : "Aucune équipe"}</p>
        </div>
        <button
          className="btn btn-primary"
          onClick={() => setAdding(true)}
          disabled={!equipe || effectif.length === 0}
          title={!equipe ? "Aucune équipe sélectionnée" : ""}
        >
          <Plus size={14}/> Nouvel entraînement
        </button>
      </header>

      <OngletsEntrainements actif="seances" />

      {erreur && (
        <p role="alert" className="panel-inset border-l-2 border-danger p-3 text-sm text-ink">{erreur}</p>
      )}

      {!loading && !erreur && !equipe && (
        <section className="panel p-6 text-sm text-muted">
          Aucune équipe sélectionnée. Choisis ton équipe dans le sélecteur
          en bas de la sidebar.
        </section>
      )}

      {equipe && (
        <>
          <BandeChiffres aria-label="Chiffres clés" chiffres={[
            { label: "Séances", valeur: seances.length },
            { label: "Effectif", valeur: effectif.length, note: "joueurs" },
            { label: "Charge totale", valeur: Math.round(chargeTotale), note: "UA-RPE" },
            { label: "Charge moyenne / séance", valeur: chargeMoyenne, note: "UA-RPE" },
          ]} />

          <section>
            {loading ? (
              <p className="text-muted text-sm">Chargement…</p>
            ) : seances.length === 0 ? (
              <p className="text-muted text-sm py-6 text-center">
                Aucune séance enregistrée pour cette équipe.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {visibles.map((s) => (
                  <div key={s.id} className="panel group relative flex flex-col gap-2 p-5">
                    <div className="flex items-center justify-between">
                      <div className="font-display text-lg font-bold text-ink">
                        {s.jour ?? ""} <span className="font-normal text-muted">{dateCourteFr(s.date)}</span>
                      </div>
                      <span className={`badge ${
                        s.type === "Physique" ? "badge-danger"
                        : s.type === "Tactique" ? "badge-accent"
                        : s.type === "Pre-match" ? "badge-amber" : ""}`}>{s.type}</span>
                    </div>
                    <div className="text-sm text-ink font-semibold">{s.theme}</div>
                    <div className="flex flex-wrap items-center gap-3 text-[13px] text-muted">
                      <span className="flex items-center gap-1"><Clock size={10}/>{s.heure ?? "—"} · {s.dureeMin}'</span>
                      {s.terrain && <span className="flex items-center gap-1"><MapPin size={10}/>{s.terrain}</span>}
                      {s.espace && <span className="flex items-center gap-1"><Maximize2 size={10}/>{libelleEspace(s.espace)}</span>}
                    </div>
                    <div className="flex items-center gap-4 mt-1">
                      <div className="flex-1">
                        <div className="flex items-center justify-between text-xs text-muted">
                          <span>Charge</span><span>{Math.round(s.charge)} UA-RPE</span>
                        </div>
                        <div className="w-full bg-line h-1.5 rounded-full overflow-hidden mt-1">
                          <div className="h-full bg-ink/60" style={{ width: `${Math.min(s.charge/10, 100)}%` }}/>
                        </div>
                        {s.total > 0 && (
                          <div className="flex items-center justify-between text-xs text-muted mt-1.5"
                            data-testid="presence-seance">
                            <span>Présence</span><span>{Math.round((s.presents / s.total) * 100)} %</span>
                          </div>
                        )}
                      </div>
                      <div className="text-right">
                        <div className="text-xs text-muted">Présents</div>
                        <div className="font-display text-xl font-bold tabular-nums">{s.presents}<span className="text-muted">/{s.total}</span></div>
                      </div>
                    </div>
                    <div className="absolute top-2 right-2 flex gap-1 transition focus-within:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0">
                      <button className="btn text-[10px]" onClick={() => setEditing(s)} title="Modifier">
                        <Pencil size={10}/>
                      </button>
                      <button className="btn text-[10px] text-danger" onClick={() => onDelete(s.id)} title="Supprimer">
                        <Trash2 size={10}/>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {nbPages > 1 && (
              <nav className="flex items-center justify-center gap-3 mt-4" aria-label="Pagination des séances">
                <button className="btn text-xs" disabled={pageCourante <= 1}
                  onClick={() => setPage(pageCourante - 1)}>
                  <ChevronLeft size={12}/> Précédent
                </button>
                <span className="text-xs text-muted tabular-nums" data-testid="pagination-seances">
                  Page {pageCourante} / {nbPages}
                </span>
                <button className="btn text-xs" disabled={pageCourante >= nbPages}
                  onClick={() => setPage(pageCourante + 1)}>
                  Suivant <ChevronRight size={12}/>
                </button>
              </nav>
            )}
          </section>

          <section className="panel p-5">
            <h2 className="titre-bloc mb-3">Charge par séance (UA-RPE)</h2>
            <Sparkline values={[...recentes].reverse().map((s) => s.charge)} width={620} height={120} color="rgb(var(--accent))"/>
            <p className="mt-2 text-[13px] text-muted">
              Charge calculée via la méthode session-RPE (Foster) :
              <span className="text-ink"> durée x intensité x facteur_type x facteur_espace</span>.
              Référence match officiel ~700-900 UA-RPE.
            </p>
          </section>

          {presenceMoyenne !== null && (
            <section className="panel p-5" data-testid="presence-moyenne">
              <div className="flex items-center justify-between mb-3">
                <h2 className="titre-bloc">Présence par séance (%)</h2>
                <span className="badge badge-accent">Moyenne : {presenceMoyenne} %</span>
              </div>
              <Sparkline values={[...recentes].reverse().filter((s) => s.total > 0)
                .map((s) => Math.round((s.presents / s.total) * 100))}
                width={620} height={120} color="rgb(var(--accent))"/>
            </section>
          )}
        </>
      )}

      {adding && equipe && (
        <SeanceModal
          equipeId={equipe.id}
          effectif={effectif}
          onClose={() => setAdding(false)}
          onSaved={async () => { setAdding(false); await reload(); }}
        />
      )}
      {editing && equipe && (
        <SeanceModal
          equipeId={equipe.id}
          effectif={effectif}
          seance={editing}
          onClose={() => setEditing(null)}
          onSaved={async () => { setEditing(null); await reload(); }}
        />
      )}
    </div>
  );
}
