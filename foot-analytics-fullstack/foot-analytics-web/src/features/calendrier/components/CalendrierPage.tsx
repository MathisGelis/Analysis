"use client";
// src/features/calendrier/components/CalendrierPage.tsx
//
// Calendrier mensuel interactif :
//  - Navigation mois (<- ->) + bouton "Aujourd'hui"
//  - Jour actuel mis en evidence (border accent)
//  - Matchs reels (api.matchs) de l'equipe propre
//  - Entrainements reels (api.entrainements) de l'equipe propre
//  - Evenements "Autre" (reunions, deplacements, etc.) gardes par le serveur, par equipe
//  - Jours d'entrainement prevus recurrents (gardes par le serveur, par equipe : les memes sur tous les appareils)
//
// CREATION : 3 boutons distincts au survol (+E entrainement, +M match,
// +A autre). Chacun ouvre sa propre modale dediee.
//  - Entrainement -> reutilise <SeanceModal/> (la MEME que /entrainements)
//  - Match -> <MatchModal/> : type championnat/coupe/amical + adversaire
//    texte libre (datalist clubs)
//  - Autre -> <AutreEventModal/> : titre, description, heure

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarCheck, CalendarSync, ChevronLeft, ChevronRight, Dumbbell,
  FileText, Save, Settings2, TriangleAlert, Trophy, X,
  Calendar as CalIcon, Trash2,
} from "lucide-react";

import { api, messageApi } from "@/shared/lib/api";
import { useOwnEquipe } from "@/features/equipes/lib/own-equipe-context";
import { Modal } from "@/shared/ui/Modal";
import type { ClubChoix } from "@/features/calendrier/lib/adversaires";
import { SeanceModal } from "@/features/entrainements/components/SeanceModal";
import { TimePicker24 } from "@/shared/ui/TimePicker24";
import { ClubBadge } from "@/features/clubs/components/ClubBadge";
import { SaisonGuard, useLectureSeule } from "@/features/saisons/components/SaisonGuard";
import { dateVersIso, moisInitial } from "@/features/calendrier/lib/calendrier";
import { useAjouterClub } from "@/features/clubs/lib/clubs-context";

import { estMatchJoue } from "@/features/matchs/lib/match-joue";
import { cleAutres, clePlanning, lireAutresLocaux, lirePlanningLocal } from "../lib/ancien-stockage";
import { AdversairePicker } from "./AdversairePicker";
import { CalendrierFffPanneau } from "./CalendrierFffPanneau";
import { AvertissementSante } from "@/shared/ui/AvertissementSante";
import { libelleJournee } from "@/features/matchs/lib/matchs-equipe";

/** "Janv.", "Déc.", mais "Mars" et "Août" en entier. */
const abrege = (mois: string) => (mois.length <= 5 ? mois : `${mois.slice(0, /^(Déc|Oct|Nov)/.test(mois) ? 3 : 4)}.`);
const JOURS_FR = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const MOIS_FR = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];

interface MatchEv {
  id: string; date?: string; heure?: string; journee?: string;
  clubDom: string; clubExt: string; scoreDom: number; scoreExt: number;
  equipeDomId?: string | null; equipeExtId?: string | null; statut?: string;
  competition?: string;
  calendrierDisparu?: boolean;
}
interface AutreEv {
  id: string; date: string; heure?: string;
  titre: string; description?: string;
}

/** L'ancien stockage du navigateur : lecture et effacement sans jamais lever (stockage indisponible, navigation privee). */
function localStorageSur(cle: string): string | null { try { return localStorage.getItem(cle); } catch { return null; } }
function retirerLocal(cle: string) { try { localStorage.removeItem(cle); } catch { /* indisponible */ } }

function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function startOfMonth(d: Date) { return new Date(d.getFullYear(), d.getMonth(), 1); }
function addMonths(d: Date, n: number) { return new Date(d.getFullYear(), d.getMonth() + n, 1); }
function dowFR(d: Date) { return (d.getDay() + 6) % 7; } // Lun=0...Dim=6

export default function Calendrier() {
  return (
    <SaisonGuard libelle="Le calendrier">
      <CalendrierContent/>
    </SaisonGuard>
  );
}

function CalendrierContent() {
  const lectureSeule = useLectureSeule();
  const { equipeId, saisonId } = useOwnEquipe();
  const [cursor, setCursor] = useState<Date>(() => startOfMonth(new Date()));
  const [seances, setSeances] = useState<any[]>([]);
  const [matchs, setMatchs] = useState<MatchEv[]>([]);
  const [clubs, setClubs] = useState<any[]>([]);
  const [equipes, setEquipes] = useState<any[]>([]);
  const [effectif, setEffectif] = useState<any[]>([]);
  const [autres, setAutres] = useState<AutreEv[]>([]);
  const [planning, setPlanning] = useState<{ jours: number[]; heure: string }>(
    () => ({ jours: [1, 3], heure: "19:30" }),  // Mar/Jeu par defaut
  );
  const [planningOpen, setPlanningOpen] = useState(false);
  const [addOpen, setAddOpen] = useState<
    null | { date: string; type: "entrainement" | "match" | "autre" }
  >(null);
  const [seanceEdit, setSeanceEdit] = useState<any | null>(null);
  const [fffOpen, setFffOpen] = useState(false);

  // Le planning et les evenements « autre » de l'equipe viennent du serveur. Ce qu'un navigateur gardait de l'ancien stockage local est
  // repris une seule fois (envoye si le serveur n'a rien), puis efface.
  const [erreurPlanning, setErreurPlanning] = useState<string | null>(null);
  useEffect(() => {
    if (!equipeId) return;
    let actif = true;
    (async () => {
      try {
        const serveur = await api.planningEquipe(equipeId);
        let planningFinal = serveur.planning;
        let autresFinal = serveur.autres;
        const localP = lirePlanningLocal(localStorageSur(clePlanning(equipeId)));
        const localA = lireAutresLocaux(localStorageSur(cleAutres(equipeId)));
        if (!planningFinal && localP) planningFinal = await api.enregistrerPlanning(equipeId, localP);
        const connus = new Set(autresFinal.map((a) => a.id));
        for (const e of localA) {
          if (connus.has(e.id)) continue;
          await api.enregistrerAutre(equipeId, e);
          autresFinal = [...autresFinal, e];
        }
        retirerLocal(clePlanning(equipeId)); retirerLocal(cleAutres(equipeId));
        if (!actif) return;
        if (planningFinal) setPlanning(planningFinal);
        setAutres(autresFinal);
        setErreurPlanning(null);
      } catch (e) {
        if (actif) setErreurPlanning(messageApi(e, "Impossible de charger le planning de l'équipe."));
      }
    })();
    return () => { actif = false; };
  }, [equipeId]);

  // Charge les donnees au montage et a chaque changement d'equipe.
  const [erreurDonnees, setErreurDonnees] = useState<string | null>(null);
  useEffect(() => {
    if (!equipeId) return;
    // `actif` : si l'equipe change avant la fin du chargement, la reponse de l'equipe precedente est ignoree.
    let actif = true;
    (async () => {
      try {
        const [s, m, c, e, eff, saisons] = await Promise.all([
          api.entrainements(equipeId),
          api.matchs(),
          api.clubs(),
          api.equipes(),
          api.effectifEquipe(equipeId),
          api.saisons(),
        ]);
        if (!actif) return;
        // Ouvre le calendrier sur un mois de la SAISON choisie (et non sur
        // "aujourd'hui" d'office : une saison archivee y serait vide).
        const saison = saisons.find((x: any) => x.id === saisonId) ?? null;
        setCursor(moisInitial(saison, m
          .filter((mm: any) => mm.equipeDomId === equipeId || mm.equipeExtId === equipeId)
          .map((mm: any) => mm.date)));
        setSeances(s);
        setEquipes(e);
        setClubs(c);
        setEffectif(eff);
        setMatchs(m.filter((mm: any) =>
          mm.equipeDomId === equipeId || mm.equipeExtId === equipeId));
        setErreurDonnees(null);
      } catch (e) {
        if (actif) setErreurDonnees(messageApi(e, "Impossible de charger le calendrier."));
      }
    })();
    return () => { actif = false; };
  }, [equipeId, saisonId]);

  const reload = async () => {
    if (!equipeId) return;
    // Les clubs aussi : un adversaire cree depuis la modale doit s'afficher par son nom, pas par son identifiant.
    const [s, m, c, e] = await Promise.all([
      api.entrainements(equipeId),
      api.matchs(),
      api.clubs(),
      api.equipes(),
    ]);
    setSeances(s);
    setClubs(c);
    setEquipes(e);
    setMatchs(m.filter((mm: any) =>
      mm.equipeDomId === equipeId || mm.equipeExtId === equipeId));
  };

  // Les jours du mois, rien d'autre : les cases vides avant le 1er et apres le dernier jour ne sont plus des elements du DOM
  // (une quarantaine d'<div> pour rien), le 1er jour est simplement decale de `debutColonne` colonnes sur la grille de 7.
  const { mois, debutColonne } = useMemo(() => {
    const nbDays = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
    const jours: { date: Date; iso: string }[] = [];
    for (let i = 1; i <= nbDays; i++) {
      const d = new Date(cursor.getFullYear(), cursor.getMonth(), i);
      jours.push({ date: d, iso: isoDate(d) });
    }
    return { mois: jours, debutColonne: dowFR(startOfMonth(cursor)) + 1 };
  }, [cursor]);
  /** Premiere colonne libre apres le dernier jour (8 : la derniere semaine est complete). */
  const finColonne = ((debutColonne - 1 + mois.length - 1) % 7) + 2;

  const todayIso = isoDate(new Date());

  const seancesParDate = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const s of seances) {
      const iso = dateVersIso(s.date);
      if (!iso) continue;
      const arr = map.get(iso) ?? [];
      arr.push(s);
      map.set(iso, arr);
    }
    return map;
  }, [seances]);
  const matchsParDate = useMemo(() => {
    const map = new Map<string, MatchEv[]>();
    for (const m of matchs) {
      // Les FMI datent en JJ/MM/AAAA : cle normalisee en AAAA-MM-JJ.
      const iso = dateVersIso(m.date);
      if (!iso) continue;
      const arr = map.get(iso) ?? [];
      arr.push(m);
      map.set(iso, arr);
    }
    return map;
  }, [matchs]);
  const autresParDate = useMemo(() => {
    const map = new Map<string, AutreEv[]>();
    for (const a of autres) {
      const arr = map.get(a.date) ?? [];
      arr.push(a);
      map.set(a.date, arr);
    }
    return map;
  }, [autres]);

  // Ajoute / supprime un evenement "Autre" : affiche tout de suite, enregistre sur le serveur, annule l'affichage si le serveur refuse.
  const ajouterAutre = async (ev: AutreEv) => {
    if (!equipeId) return;
    setAutres((l) => [...l, ev]);
    try { await api.enregistrerAutre(equipeId, ev); setErreurPlanning(null); }
    catch (e) { setAutres((l) => l.filter((a) => a.id !== ev.id)); setErreurPlanning(messageApi(e, "Enregistrement impossible.")); }
  };
  const removeAutre = async (id: string) => {
    if (!equipeId) return;
    const avant = autres;
    setAutres((l) => l.filter((a) => a.id !== id));
    try { await api.supprimerAutre(equipeId, id); setErreurPlanning(null); }
    catch (e) { setAutres(avant); setErreurPlanning(messageApi(e, "Suppression impossible.")); }
  };

  const savePlanning = async (p: { jours: number[]; heure: string }) => {
    if (!equipeId) return;
    const avant = planning;
    setPlanning(p);
    try { setPlanning(await api.enregistrerPlanning(equipeId, p)); setErreurPlanning(null); }
    catch (e) { setPlanning(avant); setErreurPlanning(messageApi(e, "Enregistrement impossible.")); }
  };

  if (!equipeId) {
    return (
      <div className="space-y-6 fade-up">
        <h1 className="font-display text-2xl font-bold text-ink">Calendrier</h1>
        <p className="text-muted">Sélectionne une équipe dans la sidebar.</p>
      </div>
    );
  }

  const monEquipe = equipes.find((e) => e.id === equipeId);

  return (
    <div className="space-y-6 fade-up">
      <header className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink">
            {MOIS_FR[cursor.getMonth()]} {cursor.getFullYear()}
          </h1>
          <p className="mt-1 text-sm text-muted">Vue mensuelle</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button className="btn" onClick={() => setCursor((d) => addMonths(d, -1))}>
            <ChevronLeft size={14}/> {abrege(MOIS_FR[addMonths(cursor, -1).getMonth()])}
          </button>
          <button className="btn" onClick={() => setCursor(startOfMonth(new Date()))}>
            Aujourd'hui
          </button>
          <button className="btn" onClick={() => setCursor((d) => addMonths(d, 1))}>
            {abrege(MOIS_FR[addMonths(cursor, 1).getMonth()])} <ChevronRight size={14}/>
          </button>
          <button className="btn" onClick={() => setFffOpen(true)} disabled={lectureSeule || !monEquipe} data-testid="cal-fff-ouvrir"
            title={lectureSeule ? "Saison archivée : consultation seule" : "Importer les matchs depuis le calendrier FFF (myFFF)"}>
            <CalendarSync size={14}/> Calendrier FFF
          </button>
          <button className="btn" onClick={() => setPlanningOpen(true)}
            disabled={lectureSeule}
            title={lectureSeule ? "Saison archivée : consultation seule" : undefined}>
            <Settings2 size={14}/> Jours prévus
          </button>
        </div>
      </header>

      {erreurDonnees && (
        <p role="alert" className="panel-inset border-l-2 border-danger p-3 text-sm text-ink">{erreurDonnees}</p>
      )}
      {erreurPlanning && (
        <p role="alert" className="panel-inset border-l-2 border-danger p-3 text-sm text-ink">{erreurPlanning}</p>
      )}

      {/* Legende */}
      <div className="flex flex-wrap gap-5 text-[13px] text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-accent/30"/> Match
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-line2"/> Entraînement
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm border border-line2"/> Autre
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm border border-dashed border-line2"/> Jour prévu (sans séance)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm border-2 border-accent"/> Aujourd'hui
        </span>
      </div>

      {/* Grille */}
      <section className="panel overflow-hidden">
        <div className="hidden grid-cols-7 border-b border-line md:grid">
          {JOURS_FR.map((j) => (
            <div key={j} className="px-3 py-2 text-[13px] text-muted">
              {j}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-px bg-line md:grid-cols-7">
          {/* Hors du mois : une seule plage au fond de la page, avant le 1er puis apres le dernier jour. */}
          {debutColonne > 1 && <div aria-hidden className="hidden bg-[rgb(var(--bg))] md:block" style={{ gridColumn: `1 / ${debutColonne}` }} />}
          {mois.map((slot, i) => {
            const iso = slot.iso;
            const isToday = iso === todayIso;
            const dow = dowFR(slot.date);
            const jourPrevu = planning.jours.includes(dow);
            const sList = seancesParDate.get(iso) ?? [];
            const mList = matchsParDate.get(iso) ?? [];
            const aList = autresParDate.get(iso) ?? [];
            const showPlaceholder = jourPrevu
              && sList.length === 0 && mList.length === 0;

            // Mobile : une liste d'agenda, sans les jours vides (la grille de 7 colonnes y serait illisible).
            const videMobile = !isToday && sList.length === 0 && mList.length === 0
              && aList.length === 0 && !showPlaceholder;
            return (
              <div key={iso}
                style={i === 0 ? ({ "--debut": debutColonne } as React.CSSProperties) : undefined}
                className={`relative bg-panel p-3 group md:min-h-[116px] md:p-2 ${i === 0 ? "md:[grid-column-start:var(--debut)]" : ""} ${
                  videMobile ? "hidden md:block" : ""
                } ${isToday ? "ring-2 ring-inset ring-accent" : ""}`} aria-current={isToday ? "date" : undefined}>
                <div className="flex items-center justify-between">
                  {/* Le jour de la semaine (mobile seulement) est un contenu CSS, pas un element de plus par case. */}
                  <div data-jour={JOURS_FR[dow]} className={`font-display text-base font-bold tabular-nums max-md:before:content-[attr(data-jour)] max-md:before:mr-1.5 ${
                    isToday ? "text-accent" : "text-ink"
                  }`}>
                    {slot.date.getDate()}
                  </div>
                  {/* Visibles au survol, au clavier (focus) et en permanence sur ecran tactile (pas de survol). */}
                  <div className={`transition gap-0.5 [@media(hover:hover)]:md:opacity-0 [@media(hover:hover)]:md:group-hover:opacity-100 group-focus-within:opacity-100! ${
                    lectureSeule ? "hidden" : "flex"
                  }`}>
                    <button
                      onClick={() => setAddOpen({ date: iso, type: "entrainement" })}
                      title="Ajouter un entraînement"
                      className="text-xs px-3 py-2 md:px-1 md:py-0.5 rounded text-muted hover:bg-panel3 hover:text-ink">+E</button>
                    <button
                      onClick={() => setAddOpen({ date: iso, type: "match" })}
                      title="Ajouter un match"
                      className="text-xs px-3 py-2 md:px-1 md:py-0.5 rounded text-muted hover:bg-panel3 hover:text-ink">+M</button>
                    <button
                      onClick={() => setAddOpen({ date: iso, type: "autre" })}
                      title="Ajouter un événement"
                      className="text-xs px-3 py-2 md:px-1 md:py-0.5 rounded text-muted hover:bg-panel3 hover:text-ink">+A</button>
                  </div>
                </div>

                <div className="mt-1 space-y-1">
                  {/* Matchs */}
                  {mList.map((m) => {
                    const dom = m.equipeDomId === equipeId;
                    const advId = dom ? m.clubExt : m.clubDom;
                    const adv = clubs.find((c) => c.id === advId);
                    const isJoue = estMatchJoue(m);
                    return (
                      <Link href={`/matchs/${m.id}`} key={m.id}
                        className="block rounded-md bg-accent/12 px-2 py-1.5 text-[13px] leading-snug text-ink hover:bg-accent/20">
                        <div className="flex items-center gap-1">
                          {advId && <ClubBadge clubId={advId} size={18}/>}
                          <span className="font-bold truncate flex-1">{adv?.nom ?? advId}</span>
                          {m.calendrierDisparu && (
                            <span title="Ne figure plus au calendrier FFF : reporté ou annulé ? À vérifier." data-testid="match-disparu" className="shrink-0">
                              <TriangleAlert size={10} className="text-amber" aria-label="Ne figure plus au calendrier FFF"/>
                            </span>
                          )}
                          <span className="text-xs text-muted" title={dom ? "À domicile" : "À l'extérieur"}>{dom ? "D" : "E"}</span>
                        </div>
                        <div className="truncate text-xs text-muted">
                          {isJoue && <b className="mr-1.5 font-display text-sm text-ink">{dom ? m.scoreDom : m.scoreExt}-{dom ? m.scoreExt : m.scoreDom}</b>}
                          {[m.journee ? libelleJournee(m.journee) : m.competition, isJoue ? null : m.heure].filter(Boolean).join(", ")}
                        </div>
                      </Link>
                    );
                  })}
                  {/* Entrainements */}
                  {sList.map((s) => (
                    <button key={s.id} type="button"
                      onClick={() => setSeanceEdit(s)}
                      disabled={lectureSeule}
                      title={lectureSeule ? "Saison archivée : consultation seule" : "Modifier la séance"}
                      className="block w-full text-left rounded-md bg-panel3 px-2 py-1.5 text-[13px] leading-snug text-ink enabled:hover:bg-line">
                      <div className="flex items-center gap-1">
                        <Dumbbell size={13} className="shrink-0 text-muted" aria-hidden/>
                        <span className="font-bold truncate">{s.type ?? "Entr."}</span>
                        <span className="ml-auto text-xs text-muted">{s.heure ?? ""}</span>
                      </div>
                      {s.theme && (
                        <div className="truncate text-xs text-muted">{s.theme}</div>
                      )}
                    </button>
                  ))}
                  {/* Autres */}
                  {aList.map((a) => (
                    <div key={a.id}
                      className="relative rounded-md border border-line px-2 py-1.5 text-[13px] leading-snug text-ink group/autre">
                      <div className="flex items-center gap-1">
                        <FileText size={13} className="shrink-0 text-muted" aria-hidden/>
                        <span className="font-bold truncate flex-1">{a.titre}</span>
                        <span className="text-xs text-muted">{a.heure ?? ""}</span>
                        <button onClick={() => removeAutre(a.id)}
                          title="Supprimer"
                          hidden={lectureSeule}
                          className="opacity-0 group-hover/autre:opacity-100 text-danger hover:bg-danger/20 rounded p-0.5">
                          <Trash2 size={12}/>
                        </button>
                      </div>
                      {a.description && (
                        <div className="truncate text-xs text-muted">{a.description}</div>
                      )}
                    </div>
                  ))}
                  {/* Placeholder jour d'entrainement prevu */}
                  {showPlaceholder && !lectureSeule && (
                    <button onClick={() => setAddOpen({ date: iso, type: "entrainement" })}
                      className="w-full rounded-md border border-dashed border-line2 px-2 py-1.5 text-left text-[13px] leading-snug text-muted transition hover:border-ink/40 hover:text-ink">
                      <div className="flex items-center gap-1">
                        <CalendarCheck size={13} className="shrink-0" aria-hidden/>
                        <span>Entraînement {planning.heure}</span>
                      </div>
                      <div className="text-xs text-muted">Prévu, clic pour créer</div>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {finColonne <= 7 && <div aria-hidden className="hidden bg-[rgb(var(--bg))] md:block" style={{ gridColumn: `${finColonne} / 8` }} />}
        </div>
      </section>

      {planningOpen && (
        <PlanningModal
          planning={planning}
          onSave={(p) => { savePlanning(p); setPlanningOpen(false); }}
          onClose={() => setPlanningOpen(false)}
        />
      )}

      {fffOpen && monEquipe && (
        <CalendrierFffPanneau equipe={monEquipe} onClose={() => setFffOpen(false)} onSynchronise={reload} />
      )}

      {addOpen?.type === "entrainement" && (
        <SeanceModal
          equipeId={equipeId}
          effectif={effectif}
          defaultDate={addOpen.date}
          defaultHeure={planning.heure}
          onClose={() => setAddOpen(null)}
          onSaved={async () => { setAddOpen(null); await reload(); }}
        />
      )}
      {seanceEdit && (
        <SeanceModal
          equipeId={equipeId}
          effectif={effectif}
          seance={{ ...seanceEdit, date: dateVersIso(seanceEdit.date) ?? seanceEdit.date }}
          onClose={() => setSeanceEdit(null)}
          onSaved={async () => { setSeanceEdit(null); await reload(); }}
        />
      )}
      {addOpen?.type === "match" && (
        <MatchModal
          date={addOpen.date}
          monEquipe={monEquipe}
          clubs={clubs}
          equipes={equipes}
          onClose={() => setAddOpen(null)}
          onSaved={async () => { setAddOpen(null); await reload(); }}
        />
      )}
      {addOpen?.type === "autre" && (
        <AutreEventModal
          date={addOpen.date}
          onClose={() => setAddOpen(null)}
          onSaved={(ev) => { void ajouterAutre(ev); setAddOpen(null); }}
        />
      )}
    </div>
  );
}

/* ---- Modale : jours d'entrainement prevus ---- */

function PlanningModal({
  planning, onSave, onClose,
}: {
  planning: { jours: number[]; heure: string };
  onSave: (p: { jours: number[]; heure: string }) => void;
  onClose: () => void;
}) {
  const [jours, setJours] = useState<Set<number>>(new Set(planning.jours));
  const [heure, setHeure] = useState(planning.heure);
  const toggle = (j: number) => {
    const next = new Set(jours);
    if (next.has(j)) next.delete(j); else next.add(j);
    setJours(next);
  };
  return (
    <Modal open={true} onClose={onClose} maxWidth="max-w-md">
      <ModalHeader
        icon={<CalIcon size={18} className="text-accent"/>}
        iconBg="bg-accent/15"
        title="Jours d'entraînement prévus"
        onClose={onClose}
      />

      <div className="space-y-5">
        <Section label="Jours de la semaine">
          <div className="flex gap-1.5 flex-wrap">
            {JOURS_FR.map((label, idx) => {
              const on = jours.has(idx);
              return (
                <button key={idx} onClick={() => toggle(idx)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition ${
                    on ? "bg-accent/15 border-accent/40 text-accent"
                       : "border-line text-muted hover:bg-line/30"
                  }`}>
                  {label}
                </button>
              );
            })}
          </div>
          <p className="text-[10px] text-faint mt-2">
            {jours.size === 0 ? "Aucun jour sélectionné." : `${jours.size} jour${jours.size > 1 ? "s" : ""} sélectionné${jours.size > 1 ? "s" : ""}.`}
          </p>
        </Section>

        <Section label="Heure de la séance">
          <TimePicker24 value={heure} onChange={setHeure}/>
        </Section>
      </div>

      <ModalFooter>
        <button onClick={onClose} className="btn">Annuler</button>
        <button onClick={() => onSave({ jours: [...jours].sort(), heure })}
          className="btn btn-accent">
          <Save size={14}/> Enregistrer
        </button>
      </ModalFooter>
    </Modal>
  );
}

/* ---- Modale : creation match ---- */

const TYPES_MATCH = ["Championnat", "Coupe", "Amical"];

function MatchModal({
  date, monEquipe, clubs, equipes, onClose, onSaved,
}: {
  date: string;
  monEquipe: any;
  clubs: any[];
  equipes: any[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const ajouterClub = useAjouterClub();
  const [typeMatch, setTypeMatch] = useState("Championnat");
  const [adversaire, setAdversaire] = useState<ClubChoix | null>(null);
  const [heure, setHeure] = useState("15:00");
  const [journee, setJournee] = useState("");
  const [domicile, setDomicile] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Clubs crees depuis cette modale : ils rejoignent la liste tout de suite (la page ne se recharge qu'a l'enregistrement).
  const [clubsCrees, setClubsCrees] = useState<ClubChoix[]>([]);
  const tousLesClubs = useMemo(
    () => [...clubs, ...clubsCrees.filter((c) => !clubs.some((x) => x.id === c.id))],
    [clubs, clubsCrees],
  );

  // Les adversaires du championnat : les clubs des autres equipes de ma poule (meme saison, competition et poule).
  const suggeres = useMemo(() => {
    if (!monEquipe) return [];
    return equipes
      .filter((e) => e.id !== monEquipe.id && e.saisonId === monEquipe.saisonId
        && (e.competitionLibelle ?? null) === (monEquipe.competitionLibelle ?? null)
        && (e.poule ?? null) === (monEquipe.poule ?? null))
      .map((e) => e.clubId as string);
  }, [equipes, monEquipe]);

  async function creerClub(nom: string): Promise<ClubChoix> {
    const club = await api.createClub({ nom });
    const choix = { id: club.id, nom: club.nom, ville: club.ville };
    setClubsCrees((l) => [...l, choix]);
    ajouterClub(club);                      // son ecusson et son nom sont connus partout, sans recharger la page
    return choix;
  }

  async function save() {
    setError(null);
    if (!monEquipe) { setError("Équipe non chargée : recharge la page."); return; }
    if (!adversaire) { setError("Choisis l'adversaire."); return; }
    setSaving(true);
    try {
      // Le champ "competition" sert a la categorie : Championnat (libelle
      // de poule), Coupe ou Amical. Pour championnat on garde le libelle
      // exact, sinon on inscrit "Coupe" / "Amical".
      const competition = typeMatch === "Championnat"
        ? (monEquipe.competitionLibelle ?? "Championnat")
        : typeMatch;

      // Pour les non-championnat, pas de poule.
      const poule = typeMatch === "Championnat" ? monEquipe.poule : null;

      await api.createMatch({
        date, heure,
        journee: typeMatch === "Championnat" && journee.trim() ? journee.trim() : null,
        clubDom: domicile ? monEquipe.clubId : adversaire.id,
        clubExt: domicile ? adversaire.id : monEquipe.clubId,
        // Mon equipe cote domicile ou visiteur : c'est ce qui rattache le match a l'equipe (calendrier, dashboard).
        equipeDomId: domicile ? monEquipe.id : undefined,
        equipeExtId: domicile ? undefined : monEquipe.id,
        competition, poule,
        saisonId: monEquipe.saisonId,
        scoreDom: 0, scoreExt: 0,
        statut: "prevu",
      });
      onSaved();
    } catch (e) {
      setError(messageApi(e));
      setSaving(false);
    }
  }

  return (
    <Modal open={true} onClose={onClose} maxWidth="max-w-lg">
      <ModalHeader
        icon={<Trophy size={18} className="text-accent"/>}
        iconBg="bg-accent/15"
        title="Nouveau match"
        subtitle={`Date : ${formatDateFr(date)}`}
        onClose={onClose}
      />

      <div className="space-y-5">
        {/* Type de match : pills cliquables, plus visuel qu'un select */}
        <Section label="Type de match">
          <div className="flex gap-1.5">
            {TYPES_MATCH.map((t) => {
              const on = typeMatch === t;
              return (
                <button key={t} onClick={() => setTypeMatch(t)}
                  className={`flex-1 px-3 py-2 rounded-md text-xs font-semibold border transition ${
                    on ? "bg-accent/15 border-accent/40 text-accent"
                       : "border-line text-muted hover:bg-line/30"
                  }`}>
                  {t}
                </button>
              );
            })}
          </div>
        </Section>

        <Section label="Adversaire">
          <AdversairePicker
            clubs={tousLesClubs} monClubId={monEquipe?.clubId} suggeres={suggeres}
            valeur={adversaire} onChange={setAdversaire} onCreer={creerClub}
          />
        </Section>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Section label="Heure">
            <TimePicker24 value={heure} onChange={setHeure}/>
          </Section>
          <Section label="Côté">
            <div className="flex gap-1.5">
              <button onClick={() => setDomicile(true)}
                className={`flex-1 px-3 py-2 rounded-md text-xs font-semibold border transition ${
                  domicile ? "bg-accent/15 border-accent/40 text-accent"
                          : "border-line text-muted hover:bg-line/30"
                }`}>
                Domicile
              </button>
              <button onClick={() => setDomicile(false)}
                className={`flex-1 px-3 py-2 rounded-md text-xs font-semibold border transition ${
                  !domicile ? "bg-accent/15 border-accent/40 text-accent"
                            : "border-line text-muted hover:bg-line/30"
                }`}>
                Extérieur
              </button>
            </div>
          </Section>
        </div>

        {typeMatch === "Championnat" && (
          <Section label="Journée (optionnel)">
            <input className="inp" value={journee}
              onChange={(e) => setJournee(e.target.value)}
              placeholder="J23"/>
          </Section>
        )}

        {error && (
          <div className="text-xs text-danger bg-danger/10 border border-danger/30 rounded-md px-3 py-2">
            {error}
          </div>
        )}
      </div>

      <ModalFooter>
        <button className="btn" onClick={onClose}>Annuler</button>
        <button className="btn btn-accent" onClick={save} disabled={saving || !monEquipe}>
          <Save size={14}/> {saving ? "Sauvegarde..." : "Créer le match"}
        </button>
      </ModalFooter>
    </Modal>
  );
}

/* ---- Modale : evenement "Autre" (reunion, deplacement, etc.) ---- */

function AutreEventModal({
  date, onClose, onSaved,
}: {
  date: string;
  onClose: () => void;
  onSaved: (ev: AutreEv) => void;
}) {
  const [titre, setTitre] = useState("");
  const [description, setDescription] = useState("");
  const [heure, setHeure] = useState("");
  const [error, setError] = useState<string | null>(null);

  function save() {
    setError(null);
    if (!titre.trim()) { setError("Renseigné un titre."); return; }
    const ev: AutreEv = {
      id: `autre-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      date,
      heure: heure || undefined,
      titre: titre.trim(),
      description: description.trim() || undefined,
    };
    onSaved(ev);
  }

  return (
    <Modal open={true} onClose={onClose} maxWidth="max-w-md">
      <ModalHeader
        icon={<FileText size={18} className="text-sky"/>}
        iconBg="bg-sky/15"
        title="Autre événement"
        subtitle={`Date : ${formatDateFr(date)}`}
        onClose={onClose}
      />

      <div className="space-y-5">
        <p className="text-xs text-muted leading-relaxed">
          Réunion, déplacement, formation, événement administratif... Enregistré
          pour l&apos;équipe : visible sur tous les appareils.
        </p>

        <Section label="Titre">
          <input className="inp" value={titre} autoFocus
            onChange={(e) => setTitre(e.target.value)}
            placeholder="Réunion staff / AG club / etc."/>
        </Section>

        <Section label="Heure (optionnel)">
          <TimePicker24 value={heure} onChange={setHeure} allowEmpty/>
        </Section>

        <Section label="Description (optionnel)">
          <textarea className="inp min-h-[90px]" value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Lieu, participants, sujets..."/>
          <AvertissementSante texte={description} className="mt-1" />
        </Section>

        {error && (
          <div className="text-xs text-danger bg-danger/10 border border-danger/30 rounded-md px-3 py-2">
            {error}
          </div>
        )}
      </div>

      <ModalFooter>
        <button className="btn" onClick={onClose}>Annuler</button>
        <button className="btn btn-accent" onClick={save}>
          <Save size={14}/> Ajouter
        </button>
      </ModalFooter>
    </Modal>
  );
}

/* ---- Helpers communs aux modales ---- */

/**
 * En-tete uniformise : icone dans une pastille coloree, titre + sous-titre,
 * bouton de fermeture. Trait de separation en bas.
 *
 * Pas de padding lateral : le composant Modal de base applique deja un p-6.
 */
function ModalHeader({
  icon, iconBg, title, subtitle, onClose,
}: {
  icon: React.ReactNode;
  iconBg: string;
  title: string;
  subtitle?: string;
  onClose: () => void;
}) {
  return (
    <div className="flex items-center gap-3 pb-4 mb-5 border-b border-line">
      <div className={`w-10 h-10 rounded-lg grid place-items-center shrink-0 ${iconBg}`}>
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <h2 className="font-display text-lg font-bold text-ink leading-tight">
          {title}
        </h2>
        {subtitle && (
          <p className="text-xs text-muted mt-0.5">{subtitle}</p>
        )}
      </div>
      <button
        onClick={onClose}
        className="w-8 h-8 rounded-md grid place-items-center hover:bg-line/40 text-faint hover:text-ink transition"
        title="Fermer"
      >
        <X size={15}/>
      </button>
    </div>
  );
}

/**
 * Pied de modale : ligne de separation et boutons alignes a droite.
 * Les enfants doivent etre les boutons d'action (annuler + valider).
 */
function ModalFooter({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex justify-end gap-2 pt-4 mt-5 border-t border-line">
      {children}
    </div>
  );
}

/** Section labellisee, espacee, pour les blocs de formulaire. */
function Section({
  label, children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-[0.18em] text-faint font-semibold mb-2">
        {label}
      </div>
      {children}
    </div>
  );
}

/** "12 mars 2026" : format lisible en francais. */
function formatDateFr(iso: string): string {
  const [y, m, d] = iso.split("-").map((n) => parseInt(n, 10));
  if (!y || !m || !d) return iso;
  return `${d} ${MOIS_FR[m - 1].toLowerCase()} ${y}`;
}
