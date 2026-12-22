// src/features/joueurs/components/JoueurPage.tsx
// Fiche joueur 100% dynamique : donnees, fatigue (charge d'entrainement +
// charge en match), charge des seances et historique de matchs viennent tous de l'API.

import { notFound } from "next/navigation";
import Link from "next/link";
import {
  Activity, AlertTriangle, Calendar, Dumbbell, Footprints,
  Ruler, Scale, Star, Target,
} from "lucide-react";

import { api } from "@/shared/lib/api";
import { getOwnSaisonIdServer } from "@/features/equipes/lib/own-equipe";
import { getOwnClubIdServer } from "@/features/equipes/lib/own-club";
import { StatsDirectJoueur } from "@/features/analyse-jeu/components/StatsDirectJoueur";
import { choisirSaisonFiche, indiceDiscipline, numeroPrincipal } from "@/features/joueurs/lib/fiche-joueur";
import { BandeChiffres } from "@/shared/ui/BandeChiffres";
import { Sparkline } from "@/shared/ui/Charts";
import { Cartons } from "@/shared/ui/FaitsMatch";
import { decimal } from "@/features/analyse/lib/tendances-format";
import { LIBELLE_NIVEAU, lireDetailFatigue, niveauFatigue, TEXTE_NIVEAU } from "@/features/joueurs/lib/fatigue";
import { classeBadgeMutation } from "@/features/tactique/lib/mutations";
import { ClubBadge } from "@/features/clubs/components/ClubBadge";
import { Maillot } from "@/features/clubs/components/Maillot";
import { BlessuresEditeur } from "@/features/medical/components/BlessuresEditeur";

import { JoueurEditButton } from "./JoueurEditButton";
import { InfoScore } from "@/features/transparence/components/InfoScore";
import { FatigueBar } from "./FatigueBar";
import { MinutesParMatch } from "./MinutesParMatch";
import { FatiguePanel, FatigueLegende } from "./FatiguePanel";
import { SignalerErreur } from "./SignalerErreur";
import { TerrainPostes } from "./TerrainPostes";
import { HistoriqueClub } from "./HistoriqueClub";
import { JoueurTabs } from "./JoueurTabs";
import { CorpsHumain } from "./CorpsHumain";
import { LienRetour } from "@/features/shell/components/LienRetour";

export default async function JoueurPage({
  params, searchParams,
}: { params: Promise<{ id: string }>; searchParams: Promise<{ saison?: string }> }) {
  const { id: joueurId } = await params;
  const { saison: saisonDemandee } = await searchParams;
  const j = await api.joueur(joueurId);
  if (!j) notFound();

  // Toute la fiche est lue sur UNE saison : celle demandee (?saison=), sinon
  // celle du selecteur, sinon la saison active. Les compteurs globaux du joueur
  // (toutes saisons confondues) ne sont jamais affiches ici.
  const [clubs, saisons, historique, equipes, blessures] = await Promise.all([
    api.clubs(),
    api.saisons(),
    api.joueurHistorique(j.id),
    api.equipes(),
    api.blessures(j.id),
  ]);
  const { saison, entree, totaux, ligne } = choisirSaisonFiche({
    historique, saisons,
    demandee: saisonDemandee, cookie: await getOwnSaisonIdServer(),
  });
  const saisonActive = !!saison?.actif;

  // Equipe et club de CETTE saison (un joueur peut avoir change de club).
  const equipe = ligne?.equipeId ? equipes.find((e: any) => e.id === ligne.equipeId) : undefined;
  const club = clubs.find((c) => c.id === (ligne?.clubId ?? j.clubId));
  const numero = numeroPrincipal(totaux.numeros) ?? j.numeroFavori ?? null;

  const [entrainements, matchsJoues] = await Promise.all([
    equipe ? api.entrainements(equipe.id) : Promise.resolve([]),
    saison ? api.joueurMatchs(j.id, saison.id, 50) : Promise.resolve([]),
  ]);

  // Saisons proposees : celles du parcours + la saison consultee.
  const saisonsProposees = saisons
    .filter((s: any) => s.id === saison?.id || historique.some((h) => h.saisonId === s.id))
    .sort((x: any, y: any) => y.anneeDebut - x.anneeDebut);

  // Fatigue, charge : mesures du MOMENT, sans sens sur une saison passee ou a venir.
  const fatigue = saisonActive ? j.scoreFatigue ?? null : null;
  const niveau = niveauFatigue(fatigue);
  const detailFatigue = saisonActive ? lireDetailFatigue(j.fatigueDetail) : null;
  const chargesRecentes = entrainements
    .filter((e: any) => e.joueursPresents?.includes(j.id))
    .slice(-8)
    .map((e: any) => Math.round(e.charge ?? 0));

  const discipline = indiceDiscipline(totaux);
  const clubProprId = await getOwnClubIdServer();
  // Fatigue, charge et suivi medical sont ceux du club du joueur : rien de tout cela sur la fiche d'un joueur d'un autre club.
  const estMonClub = j.clubId === clubProprId;

  return (
    <div className="space-y-6 fade-up">
      <div className="flex items-center justify-between">
        <LienRetour repli="/effectif" libelle="à l'effectif" />
        <JoueurEditButton joueur={j} />
      </div>

      {/* SAISON CONSULTEE : tout ce qui suit est lu sur cette saison */}
      {saisonsProposees.length > 0 && (
        <nav aria-label="Saison consultée" className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] uppercase tracking-wider text-faint flex items-center gap-1.5">
            <Calendar size={11} className="text-accent"/> Saison
          </span>
          {saisonsProposees.map((s: any) => (
            <Link key={s.id} href={`/joueur/${j.id}?saison=${s.id}`} scroll={false}
              aria-current={s.id === saison?.id ? "true" : undefined}
              className={`badge ${s.id === saison?.id ? "badge-accent" : "hover:text-ink"}`}>
              {s.nom}{s.actif ? " · en cours" : ""}
            </Link>
          ))}
        </nav>
      )}

      {/* IDENTITE : le maillot, le nom, une phrase, puis les chiffres de la saison */}
      <header className="panel overflow-hidden">
        <div className="flex flex-wrap items-center gap-x-7 gap-y-5 p-5 sm:p-6">
          <span className="shrink-0" title="Numéro le plus porté sur la saison">
            <Maillot clubId={club?.id ?? j.clubId} numero={numero} nom={j.nom} gardien={j.poste === "GB"} taille={104} className="max-sm:h-[80px] max-sm:w-[76px]" />
          </span>
          <div className="min-w-0 flex-1 basis-[180px] sm:basis-[260px]">
            <h1 className="font-display text-2xl font-bold leading-tight text-ink break-words sm:text-4xl">{j.prenom} {j.nom}</h1>
            <p className="mt-1 text-[15px] leading-relaxed text-muted">
              {[numero !== null ? `N° ${numero}` : null, j.poste ?? null].filter(Boolean).join(", ")}
              {club && <>{numero !== null || j.poste ? ", " : ""}<Link href={`/club/${club.id}`} className="text-ink hover:text-accent">{club.nom}</Link></>}
              {equipe && <>, <span title={equipe.nom}>{[equipe.categorie, equipe.division, equipe.poule ? `Poule ${equipe.poule}` : null].filter(Boolean).join(" ")}</span></>}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className={`badge ${classeBadgeMutation(j.statutMutation)}`}>{j.statutMutation ?? "—"}</span>
              {j.typeDiscipline && <span className="badge badge-danger">{j.typeDiscipline}</span>}
            </div>
            {j.commentaire && <p className="mt-2 text-[13px] text-faint">« {j.commentaire} »</p>}
          </div>
          <dl className="flex flex-wrap gap-x-9 gap-y-3">
            <Grand label="Matchs joués">{totaux.matchs}</Grand>
            <Grand label="Buts">{totaux.buts}</Grand>
            <Grand label="Passes déc.">{totaux.passesDecisives}</Grand>
            <Grand label="Minutes">{totaux.minutes}</Grand>
            {/* La note est une evaluation calculee par l'app : reservee au club du joueur. */}
            {estMonClub && <Grand label={<>Note<InfoScore id="note" /></>}>{totaux.noteMoyenne != null ? decimal(totaux.noteMoyenne, 1) : <span className="text-faint">–</span>}</Grand>}
          </dl>
        </div>
        {/* L'etat du moment : seulement pour le club du joueur (autre club : les faits des feuilles de match seulement). */}
        {estMonClub && (
          <dl className="flex flex-wrap items-center gap-x-10 gap-y-3 border-t border-line px-5 py-3.5 text-sm sm:px-6">
            <div className="flex items-center gap-3">
              <dt className="flex items-center gap-1 text-muted"><span>Fatigue</span><InfoScore id="fatigue" /></dt>
              <dd>
                {fatigue != null && niveau ? (
                  <span className="flex items-center gap-2"><FatigueBar score={fatigue} detail={j.fatigueDetail} largeur="w-24" /><span className={TEXTE_NIVEAU[niveau]}>{LIBELLE_NIVEAU[niveau]}</span></span>
                ) : (
                  <span className="text-faint">{!saisonActive ? "Mesure de la saison en cours" : detailFatigue?.raison === "indisponible" ? "Joueur indisponible" : "Pas de charge récente"}</span>
                )}
              </dd>
            </div>
            <div className="flex items-center gap-3">
              <dt className="flex items-center gap-1 text-muted"><span>Charge 7 jours</span><InfoScore id="acwr" /></dt>
              <dd>
                {saisonActive && j.chargeAcute7j != null ? (
                  <span className="tabular-nums text-ink">{Math.round(j.chargeAcute7j)} UA{j.acwr != null && <span className="text-muted">, ACWR {decimal(j.acwr, 2)}</span>}</span>
                ) : (
                  <span className="text-faint">{saisonActive ? "Pas de charge suivie" : "Mesure de la saison en cours"}</span>
                )}
              </dd>
            </div>
          </dl>
        )}
      </header>

      <JoueurTabs
        avecMedical={estMonClub}
        infosContent={
          <section className="space-y-5">
            {/* MORPHO + STATUT */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Mini icon={<Ruler size={14}/>} label="Taille"
                value={j.tailleCm ? `${j.tailleCm} cm` : "—"}/>
              <Mini icon={<Scale size={14}/>} label="Poids"
                value={j.poidsKg ? `${j.poidsKg} kg` : "—"}/>
              <Mini icon={<Footprints size={14}/>} label="Pied fort"
                value={j.piedFort ? j.piedFort.charAt(0).toUpperCase() + j.piedFort.slice(1) : "—"}/>
              <Mini icon={<Calendar size={14}/>} label="Date de naissance"
                value={j.dateNaissance ?? "—"}/>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <Mini icon={<Star size={14}/>} label="Numéro favori"
                value={j.numeroFavori ?? "—"}/>
              <Mini icon={<Target size={14}/>} label="Poste"
                value={j.poste ?? "—"}/>
              <Mini icon={<AlertTriangle size={14}/>} label="Statut"
                value={j.statutMutation ?? "—"}/>
            </div>
            {j.commentaire && (
              <section className="panel p-5">
                <div className="h-section mb-2">Commentaire</div>
                <p className="text-sm text-muted italic">« {j.commentaire} »</p>
              </section>
            )}
          </section>
        }
        statsContent={
          <section className="space-y-5">
            <div className="text-xs text-muted flex items-center gap-1.5 flex-wrap">
              <Calendar size={11} className="text-accent"/>
              Stats sur la saison <strong className="text-ink">{saison?.nom ?? "—"}</strong>
              {equipe && <span className="text-faint">· {equipe.nom}</span>}
              {!entree && <span className="text-faint">· pas inscrit sur cette saison</span>}
              {entree && totaux.matchs === 0 && (
                <span className="text-faint">· pas encore joué de match</span>
              )}
            </div>
            {/* Ce que l'en-tete ne dit pas deja */}
            <BandeChiffres aria-label="Statistiques de la saison" chiffres={[
              { label: "Titularisations", valeur: totaux.titularisations, note: `sur ${totaux.matchs} match${totaux.matchs > 1 ? "s" : ""}` },
              { label: "Minutes par match", valeur: totaux.matchs ? Math.round(totaux.minutes / totaux.matchs) : "–" },
              { label: "Buts et passes", valeur: totaux.buts + totaux.passesDecisives, note: `${totaux.buts} but${totaux.buts > 1 ? "s" : ""}, ${totaux.passesDecisives} passe${totaux.passesDecisives > 1 ? "s" : ""}` },
              { label: "Cartons", valeur: totaux.cartonsJaunes + totaux.cartonsRouges, note: <Cartons jaunes={totaux.cartonsJaunes} rouges={totaux.cartonsRouges} tiret={false} /> },
              // Indice calcule par l'app : une evaluation, reservee au club du joueur (les cartons restent des faits visibles de tous).
              ...(estMonClub ? [{
                label: "Indice discipline",
                valeur: <span className={discipline >= 80 ? "" : discipline >= 60 ? "text-amber" : "text-danger"}>{discipline}</span>, note: "sur 100",
              }] : []),
            ]} />

            {/* Temps de jeu et derniers matchs, postes occupes */}
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
              <div className="panel p-5">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <h2 className="font-display text-xl font-bold text-ink">Minutes par match</h2>
                  {matchsJoues.length > 0 && <span className="text-[13px] text-muted">Titulaire plein, remplaçant en contour</span>}
                </div>
                {matchsJoues.length === 0 ? (
                  <p className="text-sm text-muted py-4">
                    Aucune apparition en feuille de match sur cette saison.
                  </p>
                ) : (
                  <>
                  <MinutesParMatch matchs={[...matchsJoues].reverse()} nomClub={(cid) => clubs.find((c) => c.id === cid)?.nom ?? cid} />
                  <h3 className="mb-1 mt-6 text-sm text-muted">Derniers matchs</h3>
                  <table className="table-fm table-compact">
                    <thead>
                      <tr>
                        <th>J.</th><th>Adversaire</th><th className="text-right">Score</th>
                        <th className="text-right max-sm:hidden">Min.</th><th>Faits</th>
                      </tr>
                    </thead>
                    <tbody>
                      {matchsJoues.slice(0, 8).map((m) => {
                        const adv = clubs.find((c) => c.id === m.adversaireId);
                        const faits = [
                          m.buts > 0 ? `${m.buts} but${m.buts > 1 ? "s" : ""}` : null,
                          m.passesDecisives > 0 ? `${m.passesDecisives} passe${m.passesDecisives > 1 ? "s" : ""}` : null,
                        ].filter(Boolean).join(", ");
                        const sansFait = !faits && !m.cartonsJaunes && !m.cartonsRouges;
                        return (
                          <tr key={m.matchId}>
                            <td className="tabular-nums text-muted">{m.journee?.replace(/\D/g, "") || "—"}</td>
                            <td>
                              <Link href={`/club/${m.adversaireId}`} className="flex items-center gap-2.5 hover:text-accent">
                                <ClubBadge clubId={m.adversaireId} size={24} className="max-sm:hidden" />
                                <span>{adv?.nom ?? m.adversaireId}</span>
                              </Link>
                            </td>
                            <td className="text-right">
                              <Link href={`/matchs/${m.matchId}`} className="font-semibold tabular-nums hover:text-accent">
                                {m.scoreEquipe}-{m.scoreAdversaire}
                              </Link>
                            </td>
                            <td className="text-right tabular-nums max-sm:hidden" title={m.titulaire ? "Titulaire" : "Remplaçant"}>{m.minutes}</td>
                            <td className="text-muted">
                              <span className="flex flex-wrap items-center gap-2">
                                {faits}<Cartons jaunes={m.cartonsJaunes} rouges={m.cartonsRouges} tiret={sansFait} />
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  </>
                )}
              </div>
              <TerrainPostes numerosFreq={totaux.numeros} />
            </div>

            {/* Ce que le direct attribue au joueur, selon son poste : seulement les joueurs de mon club */}
            {j.clubId === clubProprId && <StatsDirectJoueur joueurId={j.id} saisonId={saison?.id} nomSaison={saison?.nom} poste={j.poste} numero={numero} />}
          </section>
        }
        medicalContent={
          <section className="space-y-5">
            {/* FATIGUE + CHARGE */}
            <div className="grid grid-cols-12 gap-4">
              <div className="col-span-12 md:col-span-5 panel p-5">
                <div className="h-section mb-3">Fatigue</div>
                {saisonActive ? (
                  <FatiguePanel score={fatigue} detail={detailFatigue} acwr={j.acwr} chargeAigue={j.chargeAcute7j} />
                ) : (
                  <p className="text-sm text-muted py-4">
                    La fatigue est une mesure du moment : elle n'est suivie que sur la saison en cours.
                  </p>
                )}
                <div className="mt-4 border-t border-line pt-3"><FatigueLegende /></div>
              </div>
              <div className="col-span-12 space-y-4 md:col-span-7">
              <div className="panel p-5">
                <div className="h-section mb-3">Charge des séances · {saison?.nom ?? "—"}</div>
                {chargesRecentes.length === 0 ? (
                  <p className="text-sm text-muted py-4">
                    Aucune présence enregistrée aux entraînements de cette saison.
                  </p>
                ) : (
                  <Sparkline values={chargesRecentes} width={500} height={120} color="rgb(var(--amber))"/>
                )}
              </div>
              <div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <Mini icon={<Activity size={14}/>} label="Fatigue"
                    value={fatigue != null ? `${fatigue}/100` : saisonActive ? "Non disponible" : "—"}/>
                  <Mini icon={<Activity size={14}/>} label="Minutes jouées 7j"
                    value={saisonActive && detailFatigue ? detailFatigue.minutes7j : "—"}/>
                  <Mini icon={<Activity size={14}/>} label="Charge 28j (UA / sem.)"
                    value={saisonActive && j.chargeChronic28j != null ? Math.round(j.chargeChronic28j) : "—"}/>
                  <Mini icon={<AlertTriangle size={14}/>} label="Blessures (toutes saisons)"
                    value={j.blessuresAnt ?? "Non disponible"}/>
                  <Mini icon={<Dumbbell size={14}/>} label="Blessures actives"
                    value={blessures.filter((b: any) => {
                      const s = (b.statut ?? "").toLowerCase();
                      return !s.includes("retabli") && !s.includes("guerie") && !s.includes("termine");
                    }).length}/>
                </div>
              </div>
              </div>
            </div>

            {/* SILHOUETTE + LISTE BLESSURES */}
            <div className="grid grid-cols-12 gap-4">
              <div className="col-span-12 md:col-span-5 panel p-5">
                <div className="h-section mb-3 flex items-center gap-2">
                  <AlertTriangle size={11} className="text-danger"/>
                  Zones touchées
                </div>
                <CorpsHumain blessures={blessures} height={360}/>
                <p className="text-[11px] text-faint text-center mt-2">
                  Rouge = blessure en cours, gris = anciennes blessures.
                </p>
              </div>
              <div className="col-span-12 md:col-span-7">
                <BlessuresEditeur
                  initialBlessures={blessures}
                  joueurs={[{ id: j.id, nom: j.nom, prenom: j.prenom }]}
                  joueurId={j.id}
                  titre="Historique des blessures"
                  compact
                />
              </div>
            </div>
          </section>
        }
        historiqueContent={
          <HistoriqueClub historique={historique} clubs={clubs} />
        }
      />
      <div className="flex justify-end"><SignalerErreur joueurId={j.id} /></div>
    </div>
  );
}

/* ----- sous-composants ----- */
/** Un chiffre de l'en-tete, sans cadre. */
function Grand({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <dt className="flex items-center gap-1 text-sm text-muted">{typeof label === "string" ? <span>{label}</span> : label}</dt>
      <dd className="font-display text-[34px] font-bold leading-[1.1] tabular-nums text-ink">{children}</dd>
    </div>
  );
}
function Mini({ icon, label, value }: { icon: React.ReactNode; label: string; value: any }) {
  return (
    <div className="panel-inset px-4 py-3">
      <div className="flex items-center gap-2 mb-1">
        <span className="text-faint">{icon}</span>
        <span className="stat-label">{label}</span>
      </div>
      <div className="font-display text-lg font-bold text-ink tabular-nums">{value}</div>
    </div>
  );
}
