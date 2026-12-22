// src/features/tactique/components/TactiquePage.tsx
//
// Composition d'equipe : dispositif, onze de depart, remplacants, capitaine, consignes. Les joueurs
// sont ceux de l'EFFECTIF de l'equipe choisie (saison comprise), le plan est enregistre en base, par
// equipe (et par match quand un match est a venir).
//
// REGLE DES MUTES : au plus 6 joueurs mutes sur la feuille de match (titulaires + remplacants), dont
// 2 maximum hors delai. Les listes grisent les joueurs qui la feraient depasser, et l'API la refuse
// a l'enregistrement.
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle, Eraser, Info, Plus, Save, Sparkles, X,
} from "lucide-react";

import { api, ApiError } from "@/shared/lib/api";
import { useOwnEquipe } from "@/features/equipes/lib/own-equipe-context";
import { useFeedback } from "@/shared/lib/feedback-context";
import { useClub } from "@/features/clubs/lib/clubs-context";
import { prochainMatch, resultatsDeLEquipe, dateLongueFr } from "@/features/matchs/lib/matchs-equipe";
import { dispositifAffiche } from "@/features/analyse/lib/dispositif-equipe";
import {
  changerDispositif, FORMATION_DEFAUT, formationDeDepart, formationsProposees, ligneDuPoste, MAX_REMPLACANTS, NB_TITULAIRES,
  nettoyerComposition, optionsJoueurs, slotsDeFormation, suggererOnze, vigilances, parseFormation,
  type JoueurTactique,
} from "@/features/tactique/lib/composition";
import { bilanMutations, categorieMutation, SIGLE_CATEGORIE } from "@/features/tactique/lib/mutations";
import type { TactiquePlan } from "@/shared/lib/types";
import { Pitch, type JoueurTerrain } from "@/shared/ui/Pitch";
import { SaisonGuard, useLectureSeule } from "@/features/saisons/components/SaisonGuard";
import { Select } from "@/shared/ui/Select";
import { FatigueBar } from "@/features/joueurs/components/FatigueBar";

import { RegleMutations } from "./RegleMutations";
import { SelecteurJoueur } from "./SelecteurJoueur";
import { DernierPlanRealise } from "./DernierPlanRealise";
import { libelleFormation } from "@/shared/lib/formation";
import { AvertissementSante } from "@/shared/ui/AvertissementSante";
import { useOwnClubId } from "@/features/equipes/lib/own-club-context";
import { encreSur, identiteClub } from "@/features/clubs/lib/club-identite";

export default function Tactique() {
  return (
    <SaisonGuard libelle="La préparation tactique">
      <TactiqueContent />
    </SaisonGuard>
  );
}

/** Un match a venir de l'equipe : adversaire, date, lieu. */
interface ProchainMatch { id: string; date: string; domicile: boolean; adversaireId: string }

function TactiqueContent() {
  const lectureSeule = useLectureSeule();
  const { equipeId, saisonId } = useOwnEquipe();
  const monClub = useClub(useOwnClubId());
  const couleurClub = monClub ? identiteClub(monClub).couleurPerso ?? undefined : undefined;
  const { notifier, confirmer } = useFeedback();

  const [chargement, setChargement] = useState(true);
  const [equipeNom, setEquipeNom] = useState("");
  const [joueurs, setJoueurs] = useState<JoueurTactique[]>([]);
  const [sansFiche, setSansFiche] = useState(0);
  const [prochain, setProchain] = useState<ProchainMatch | null>(null);

  const [formation, setFormation] = useState(FORMATION_DEFAUT);
  const [titulaires, setTitulaires] = useState<(string | null)[]>(Array(NB_TITULAIRES).fill(null));
  const [remplacants, setRemplacants] = useState<string[]>([]);
  const [capitaineId, setCapitaineId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [enregistre, setEnregistre] = useState<string | null>(null);     // instantane du plan enregistre (JSON)
  const [depart, setDepart] = useState<{ systeme: string; detail: string } | null>(null);   // dispositif identifie par le logiciel, utilise au depart
  const [modifieLe, setModifieLe] = useState<string | null>(null);
  const [sauvegarde, setSauvegarde] = useState(false);
  const [erreurRegle, setErreurRegle] = useState<string[] | null>(null);
  const [poste, setPoste] = useState<number | null>(null);               // poste selectionne sur le terrain
  const selects = useRef<(HTMLButtonElement | null)[]>([]);

  const instantane = useCallback(
    () => JSON.stringify({ formation, titulaires, remplacants, capitaineId, notes: notes.trim() }),
    [formation, titulaires, remplacants, capitaineId, notes],
  );

  // ---- Chargement : effectif, indisponibilites, prochain match, plan enregistre -----------------
  useEffect(() => {
    let annule = false;
    (async () => {
      setChargement(true);
      if (!equipeId) { setJoueurs([]); setChargement(false); return; }
      const [effectif, blessures, matchs, equipes] = await Promise.all([
        api.effectifEquipe(equipeId), api.blessures(), api.matchs(), api.equipes(),
      ]);
      if (annule) return;

      const indispo = new Set<string>(), reprise = new Set<string>();
      for (const b of blessures) {
        const st = String(b.statut ?? "");
        if (/indisp|suspendu/i.test(st)) indispo.add(b.joueurId);
        else if (/reprise/i.test(st)) reprise.add(b.joueurId);
      }
      const avecFiche = effectif.filter((j: any) => j.id);
      const liste: JoueurTactique[] = avecFiche.map((j: any) => ({
        id: j.id, nom: j.nom, prenom: j.prenom, poste: j.poste, numeroFavori: j.numeroFavori,
        statutMutation: j.statutMutation, matchs: j.matchs, titularisations: j.titularisations, minutes: j.minutes,
        noteMoyenne: j.noteMoyenne, scoreFatigue: j.scoreFatigue,
        // Expulse au dernier match : suspendu au moins un match, donc jamais propose ni suggere (calcule par l'API).
        indisponible: indispo.has(j.id) || j.suspendu === true, suspendu: j.suspendu === true, enReprise: reprise.has(j.id),
      }));
      setJoueurs(liste);
      setSansFiche(effectif.length - avecFiche.length);
      setEquipeNom(equipes.find((e: any) => e.id === equipeId)?.nom ?? "");

      const aVenir = prochainMatch(resultatsDeLEquipe(matchs, equipeId).aVenir).prochain;
      const pm: ProchainMatch | null = aVenir
        ? { id: aVenir.id, date: aVenir.date ?? "", domicile: aVenir.equipeDomId === equipeId,
            adversaireId: aVenir.equipeDomId === equipeId ? aVenir.clubExt : aVenir.clubDom }
        : null;
      setProchain(pm);

      // Plan du prochain match, sinon plan courant de l'equipe, sinon suggestion.
      let plan: TactiquePlan | null = pm ? await api.tactique(equipeId, pm.id) : null;
      if (!plan) plan = await api.tactique(equipeId);
      if (annule) return;

      const connus = new Set(liste.map((j) => j.id));
      if (plan) {
        const propre = nettoyerComposition(
          { titulaires: plan.titulaires.map((id) => id || null), remplacants: plan.remplacants }, connus,
        );
        const cap = plan.capitaineId && propre.titulaires.includes(plan.capitaineId) ? plan.capitaineId : null;
        setFormation(parseFormation(plan.formation) ? plan.formation : FORMATION_DEFAUT);
        setDepart(null);
        setTitulaires(propre.titulaires);
        setRemplacants(propre.remplacants);
        setCapitaineId(cap);
        setNotes(plan.notes ?? "");
        setModifieLe(plan.modifieLe);
        setEnregistre(JSON.stringify({
          formation: plan.formation, titulaires: propre.titulaires, remplacants: propre.remplacants,
          capitaineId: cap, notes: (plan.notes ?? "").trim(),
        }));
        if (propre.retires > 0) {
          notifier.info(`${propre.retires} joueur${propre.retires > 1 ? "s" : ""} du plan enregistré ne fait${propre.retires > 1 ? "ont" : ""} plus partie de l'effectif : poste${propre.retires > 1 ? "s" : ""} libéré${propre.retires > 1 ? "s" : ""}.`);
        }
      } else {
        // Pas de plan enregistre : on part du dispositif que le logiciel a identifie pour mon equipe (derniers matchs), a defaut
        // du dispositif par defaut.
        const clubId = equipes.find((e: any) => e.id === equipeId)?.clubId;
        const situation = clubId ? await api.situationClub(clubId, { equipeId, saisonId }) : null;
        if (annule) return;
        const identifie = dispositifAffiche(situation, null);
        const depart0 = formationDeDepart(identifie?.systeme);
        const s = suggererOnze({ formation: depart0.formation, joueurs: liste });
        setFormation(depart0.formation);
        setDepart(depart0.identifie && identifie ? { systeme: depart0.formation, detail: identifie.detail } : null);
        setTitulaires(s.titulaires);
        setRemplacants(s.remplacants);
        setCapitaineId(null);
        setNotes("");
        setModifieLe(null);
        setEnregistre(null);                   // pas de plan enregistre : la suggestion est a valider
      }
      setChargement(false);
    })().catch(() => { if (!annule) setChargement(false); });
    return () => { annule = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [equipeId]);

  // ---- Derives ---------------------------------------------------------------------------------
  const slots = useMemo(() => slotsDeFormation(formation), [formation]);
  const optionsFormations = useMemo(() => formationsProposees(formation).map((f) => ({ valeur: f, libelle: libelleFormation(f) })), [formation]);
  const parId = useMemo(() => new Map(joueurs.map((j) => [j.id, j])), [joueurs]);
  const groupe = useMemo(() => [...titulaires.filter((x): x is string => !!x), ...remplacants], [titulaires, remplacants]);
  const statutsGroupe = useMemo(() => groupe.map((id) => parId.get(id)?.statutMutation), [groupe, parId]);
  const bilan = useMemo(() => bilanMutations(statutsGroupe), [statutsGroupe]);
  const alertes = useMemo(
    () => vigilances({ formation, titulaires, remplacants, joueurs, sansMutations: true }),
    [formation, titulaires, remplacants, joueurs],
  );
  const modifie = enregistre === null || instantane() !== enregistre;
  const peutEnregistrer = !lectureSeule && !sauvegarde && bilan.valide && modifie && groupe.length > 0;

  const terrain: (JoueurTerrain | null)[] = titulaires.map((id, i) => {
    const j = id ? parId.get(id) : null;
    if (!j) return null;
    const cat = categorieMutation(j.statutMutation);
    return {
      numero: j.numeroFavori ?? i + 1, nom: j.nom, capitaine: j.id === capitaineId,
      marque: cat === "mutation" ? "M" : cat === "hors_delai" ? "HD" : null, indisponible: j.indisponible,
    };
  });

  // ---- Actions ---------------------------------------------------------------------------------
  function placer(index: number, id: string) {
    setErreurRegle(null);
    setTitulaires((t) => t.map((x, i) => (i === index ? id || null : x)));
    // Un joueur place en titulaire quitte le banc et perd le brassard s'il est remplace.
    if (id) setRemplacants((r) => r.filter((x) => x !== id));
    if (capitaineId && titulaires[index] === capitaineId && id !== capitaineId) setCapitaineId(null);
  }
  function ajouterRemplacant(id: string) {
    if (!id || remplacants.length >= MAX_REMPLACANTS) return;
    setErreurRegle(null);
    setRemplacants((r) => [...r, id]);
  }
  function retirerRemplacant(id: string) {
    setErreurRegle(null);
    setRemplacants((r) => r.filter((x) => x !== id));
  }
  function choisirFormation(nouvelle: string) {
    const { titulaires: nt, surplus } = changerDispositif(formation, nouvelle, titulaires);
    setFormation(nouvelle);
    setTitulaires(nt);
    setPoste(null);
    setErreurRegle(null);
    const place = Math.max(0, MAX_REMPLACANTS - remplacants.length);
    if (surplus.length > 0) {
      setRemplacants((r) => [...r, ...surplus.slice(0, place)]);
      notifier.info(`${surplus.length} joueur${surplus.length > 1 ? "s" : ""} sans poste dans le ${nouvelle} : passé${surplus.length > 1 ? "s" : ""} sur le banc.`);
    }
    if (capitaineId && !nt.includes(capitaineId)) setCapitaineId(null);
  }
  function suggerer() {
    const s = suggererOnze({ formation, joueurs });
    setTitulaires(s.titulaires);
    setRemplacants(s.remplacants);
    setCapitaineId(null);
    setErreurRegle(null);
    const regle = s.ecartes.filter((e) => e.raison === "regle des mutes").length;
    const indispo = s.ecartes.filter((e) => e.raison === "indisponible").length;
    const details = [indispo ? `${indispo} indisponible${indispo > 1 ? "s" : ""} écarté${indispo > 1 ? "s" : ""}` : null, regle ? `${regle} écarté${regle > 1 ? "s" : ""} par la règle des mutés` : null].filter(Boolean);
    notifier.info(`Onze suggéré d'après le temps de jeu, la note et la fraîcheur${details.length ? ` (${details.join(", ")})` : ""}.`);
  }
  async function vider() {
    if (groupe.length > 0 && !(await confirmer({ titre: "Vider la composition ?", message: "Les titulaires et les remplaçants sont retirés (rien n'est supprimé tant que tu n'enregistres pas).", libelleConfirmer: "Vider" }))) return;
    setTitulaires(Array(NB_TITULAIRES).fill(null));
    setRemplacants([]);
    setCapitaineId(null);
    setErreurRegle(null);
  }
  async function enregistrer() {
    if (!equipeId) return;
    setSauvegarde(true);
    setErreurRegle(null);
    try {
      const plan = await api.enregistrerTactique({
        equipeId, matchId: prochain?.id ?? null, formation, titulaires, remplacants,
        capitaineId, notes: notes.trim().slice(0, 600) || null,
      });
      setEnregistre(instantane());
      setModifieLe(plan.modifieLe);
      notifier.succes(prochain ? "Composition enregistrée pour le prochain match." : "Composition enregistrée.");
    } catch (e) {
      const corps = e instanceof ApiError ? e.corps : null;
      if (corps?.code === "REGLE_MUTATIONS") {
        setErreurRegle(corps.violations ?? [corps.message]);
        notifier.erreur(corps.message);
      } else {
        notifier.erreur(corps?.message ? String(corps.message) : "Enregistrement impossible. Réessaie dans un instant.");
      }
    } finally {
      setSauvegarde(false);
    }
  }
  function choisirPoste(index: number) {
    setPoste(index);
    const el = selects.current[index];
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    el?.focus({ preventScroll: true });
  }

  // ---- Etats vides -----------------------------------------------------------------------------
  if (!equipeId) {
    return <EtatVide titre="Aucune équipe sélectionnée" texte="Choisis une équipe dans le sélecteur en bas à gauche pour préparer sa composition." />;
  }
  if (chargement) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Chargement de la composition">
        <div className="h-16 animate-pulse rounded-2xl bg-panel2" />
        <div className="grid grid-cols-12 gap-4">
          <div className="col-span-12 h-[520px] animate-pulse rounded-2xl bg-panel2 lg:col-span-7" />
          <div className="col-span-12 h-[520px] animate-pulse rounded-2xl bg-panel2 lg:col-span-5" />
        </div>
      </div>
    );
  }
  if (joueurs.length === 0) {
    return (
      <EtatVide titre="Aucun joueur dans l'effectif"
        texte="La composition se construit à partir de l'effectif de l'équipe. Ajoute des joueurs ou importe une feuille de match."
        lien={{ href: "/effectif", libelle: "Ouvrir l'effectif" }} />
    );
  }

  // Pour un poste : tout l'effectif sauf les autres titulaires (un remplacant peut etre promu).
  const titulairesAilleurs = (index: number) => new Set(titulaires.filter((x, i): x is string => !!x && i !== index));

  return (
    <div className="space-y-6 fade-up">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-ink">Tactique</h1>
          <p className="mt-1 text-sm text-muted">Plan de jeu{equipeNom ? ` · ${equipeNom}` : ""}</p>
          <ProchainMatchPuce prochain={prochain} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select valeur={formation} onChange={choisirFormation} disabled={lectureSeule} className="btn" ariaLabel="Dispositif"
            options={optionsFormations} recherche={false}/>
          <button onClick={suggerer} className="btn" disabled={lectureSeule}><Sparkles size={13} /> Onze suggéré</button>
          <button onClick={vider} className="btn" disabled={lectureSeule || groupe.length === 0}><Eraser size={13} /> Vider</button>
          <button onClick={enregistrer} className="btn btn-primary" disabled={!peutEnregistrer}
            title={lectureSeule ? "Saison archivée : consultation seule"
              : !bilan.valide ? "La règle des mutés n'est pas respectée"
              : !modifie ? "Aucune modification à enregistrer" : undefined}>
            <Save size={13} /> {sauvegarde ? "Enregistrement..." : "Enregistrer"}
          </button>
        </div>
      </header>

      <p className="-mt-3 text-[11px] text-faint" role="status">
        {modifieLe && !modifie
          ? `Enregistré le ${new Date(modifieLe).toLocaleDateString("fr-FR")} à ${new Date(modifieLe).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}.`
          : modifie && enregistre !== null ? "Modifications non enregistrées." : ""}
        {sansFiche > 0 && ` ${sansFiche} joueur${sansFiche > 1 ? "s" : ""} sans fiche ne ${sansFiche > 1 ? "sont" : "est"} pas proposable${sansFiche > 1 ? "s" : ""}.`}
      </p>

      <section className="grid grid-cols-12 gap-4">
        {/* Terrain, vigilances */}
        <div className="col-span-12 space-y-4 lg:col-span-7">
          <Pitch large formation={formation} joueurs={terrain} libellesPostes={slots.map((s) => s.libelle)}
            onSelectionne={lectureSeule ? undefined : choisirPoste} indexSelectionne={poste}
            titre="Composition" oriente="bas"
            couleur={couleurClub} encre={couleurClub ? encreSur(couleurClub) : undefined} />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[13px] text-muted">
            <span className="flex items-center gap-1.5"><span className="rounded-full bg-amber px-1.5 text-[9px] font-extrabold text-[rgb(var(--bg))]">M</span> Muté</span>
            <span className="flex items-center gap-1.5"><span className="rounded-full bg-danger px-1.5 text-[9px] font-extrabold text-[rgb(var(--bg))]">HD</span> Muté hors délai</span>
            <span>Clique un poste pour le choisir.</span>
          </div>

          <section className="panel p-5" aria-labelledby="vigilances">
            <h2 id="vigilances" className="titre-bloc mb-3">Points de vigilance</h2>
            {alertes.length === 0 ? (
              <p className="text-sm text-muted">Rien à signaler : onze complet, joueurs disponibles et reposés.</p>
            ) : (
              <ul className="divide-y divide-line">
                {alertes.map((a) => (
                  <li key={a.texte} className={`flex items-start gap-2 py-2.5 text-sm first:pt-0 ${a.niveau === "alerte" ? "text-danger" : "text-muted"}`}>
                    {a.niveau === "alerte" ? <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden /> : <Info size={14} className="mt-0.5 shrink-0 text-faint" aria-hidden />}
                    {a.texte}
                  </li>
                ))}
              </ul>
            )}
            <label className="mt-4 block text-xs text-muted">
              <span className="mb-1 block text-sm text-muted">Consignes</span>
              <textarea className="inp w-full resize-y text-xs" rows={3} maxLength={600} value={notes} disabled={lectureSeule}
                onChange={(e) => setNotes(e.target.value)} placeholder="Coups de pied arrêtés, pressing, joueur à surveiller..." />
              <AvertissementSante texte={notes} className="mt-1" />
            </label>
          </section>

          {equipeId && <DernierPlanRealise equipeId={equipeId} />}
        </div>

        {/* Regle, onze, banc */}
        <div className="col-span-12 space-y-4 lg:col-span-5">
          <RegleMutations bilan={bilan} effectifTotal={joueurs.length} />
          {erreurRegle && (
            <p role="alert" className="flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden />
              Le serveur a refusé cette composition : {erreurRegle.join(" ")}
            </p>
          )}

          <section className="panel p-5" aria-labelledby="onze-depart">
            <div className="mb-3 flex items-center justify-between">
              <h2 id="onze-depart" className="titre-bloc">11 de départ</h2>
              <span className="text-sm tabular-nums text-muted" data-testid="nb-titulaires">{titulaires.filter(Boolean).length}/{NB_TITULAIRES}</span>
            </div>
            <ol className="divide-y divide-line">
              {slots.map((slot) => {
                const courant = titulaires[slot.index];
                const j = courant ? parId.get(courant) : null;
                const options = optionsJoueurs({
                  joueurs, ligne: slot.ligne, liste: groupe, ailleurs: titulairesAilleurs(slot.index), courantId: courant,
                });
                const horsLigne = !!j && ligneDuPoste(j.poste) !== null && ligneDuPoste(j.poste) !== slot.ligne;
                return (
                  <li key={slot.index}
                    className={`flex items-center gap-2 py-1.5 first:pt-0 ${poste === slot.index ? "bg-accent/10" : ""}`}>
                    <span className={`w-14 shrink-0 text-sm ${horsLigne ? "text-amber" : "text-muted"}`} title={horsLigne ? "Hors de sa ligne" : undefined}>{slot.libelle}</span>
                    <SelecteurJoueur ref={(el) => { selects.current[slot.index] = el; }}
                      ariaLabel={`Joueur pour le poste ${slot.libelle}`} valeur={courant ?? ""} options={options}
                      groupePoste={slot.ligne} vide="— Vide —" disabled={lectureSeule}
                      onChange={(id) => placer(slot.index, id)} />
                    <span className="w-16 shrink-0">{j ? <FatigueBar score={j.scoreFatigue} largeur="w-8" /> : null}</span>
                  </li>
                );
              })}
            </ol>
            <label className="mt-4 flex items-center gap-2 text-xs text-muted">
              <span className="w-14 shrink-0 text-sm text-muted">Capitaine</span>
              <Select className="inp min-w-0 flex-1 text-xs" valeur={capitaineId ?? ""} disabled={lectureSeule} ariaLabel="Capitaine"
                onChange={(v) => setCapitaineId(v || null)}
                options={[
                  { valeur: "", libelle: "— Aucun —" },
                  ...titulaires.filter((x): x is string => !!x).map((id) => {
                    const p = parId.get(id)!;
                    return { valeur: id, libelle: `${p.prenom ?? ""} ${p.nom}`.trim() };
                  }),
                ]}/>
            </label>
          </section>

          <section className="panel p-5" aria-labelledby="remplacants">
            <div className="mb-3 flex items-center justify-between">
              <h2 id="remplacants" className="titre-bloc">Remplaçants</h2>
              <span className="text-sm tabular-nums text-muted" data-testid="nb-remplacants">{remplacants.length}/{MAX_REMPLACANTS}</span>
            </div>
            {remplacants.length === 0 ? (
              <p className="mb-3 text-xs text-faint">Aucun remplaçant : ajoute-les ci-dessous.</p>
            ) : (
              <ul className="mb-3 divide-y divide-line">
                {remplacants.map((id) => {
                  const j = parId.get(id);
                  if (!j) return null;
                  const sigle = SIGLE_CATEGORIE[categorieMutation(j.statutMutation)];
                  return (
                    <li key={id} className="flex items-center gap-2 py-1.5 text-sm">
                      <span className="w-10 shrink-0 text-muted">{j.poste ?? "?"}</span>
                      <span className={`min-w-0 flex-1 truncate ${j.indisponible ? "text-danger line-through" : "text-ink"}`}>
                        {j.numeroFavori != null ? `#${j.numeroFavori} ` : ""}{j.prenom} {j.nom}
                      </span>
                      {sigle && <span className={`rounded-full px-1.5 text-[9px] font-extrabold text-[rgb(var(--bg))] ${sigle === "HD" ? "bg-danger" : "bg-amber"}`}>{sigle}</span>}
                      <FatigueBar score={j.scoreFatigue} largeur="w-10" />
                      <button className="rounded-md p-1 text-faint hover:bg-panel3 hover:text-ink disabled:opacity-40" disabled={lectureSeule}
                        onClick={() => retirerRemplacant(id)} aria-label={`Retirer ${j.prenom ?? ""} ${j.nom} du banc`}>
                        <X size={13} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {remplacants.length < MAX_REMPLACANTS && (
              <div className="flex items-center gap-2">
                <Plus size={14} className="shrink-0 text-faint" aria-hidden />
                <SelecteurJoueur ariaLabel="Ajouter un remplaçant" valeur="" vide="Ajouter un remplaçant..." disabled={lectureSeule}
                  options={optionsJoueurs({ joueurs, ligne: null, liste: groupe, ailleurs: new Set(groupe) })}
                  onChange={ajouterRemplacant} />
              </div>
            )}
          </section>
        </div>
      </section>
    </div>
  );
}

function ProchainMatchPuce({ prochain }: { prochain: ProchainMatch | null }) {
  const adversaire = useClub(prochain?.adversaireId ?? "");
  return (
    <p className="mt-0.5 text-sm text-muted">
      {prochain
        ? <>Prochain match : <b className="text-ink">{adversaire?.nom ?? "adversaire"}</b> · {prochain.date ? dateLongueFr(prochain.date) : "date à confirmer"} · {prochain.domicile ? "domicile" : "extérieur"}</>
        : "Aucun match à venir : la composition enregistrée est le plan courant de l'équipe."}
    </p>
  );
}

function EtatVide({ titre, texte, lien }: { titre: string; texte: string; lien?: { href: string; libelle: string } }) {
  return (
    <div className="space-y-6 fade-up">
      <header>
        <h1 className="font-display text-2xl font-bold text-ink">Tactique</h1>
        <p className="mt-1 text-sm text-muted">Plan de jeu</p>
      </header>
      <section className="panel p-8 text-center">
        <div className="mb-2 text-sm font-semibold text-ink">{titre}</div>
        <p className="mx-auto max-w-md text-xs text-muted">{texte}</p>
        {lien && <Link href={lien.href} className="btn btn-primary mt-4 inline-flex">{lien.libelle}</Link>}
      </section>
    </div>
  );
}
