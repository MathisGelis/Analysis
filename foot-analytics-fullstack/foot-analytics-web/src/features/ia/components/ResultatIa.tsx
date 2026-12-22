"use client";
// src/features/ia/components/ResultatIa.tsx
//
// Le resultat d'un entrainement : ce que l'IA a reussi (precision des compos, comparee a trois methodes simples), comment
// elle a progresse (courbe), ce qu'elle a appris (poids), si ses probabilites sont justes (calibration), ou elle se trompe,
// et les reglages retenus. Tout est mesure sur des matchs que l'IA n'avait pas encore vus au moment de les predire.

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";

import {
  badgeDecision, dureeFr, ecartPoints, LIBELLE_METHODE, LIBELLE_METHODE_COURT, libelleHyper, lignesDePoids, meilleureReference, METHODES, nombre, pct, verdict,
} from "@/features/ia/lib/ia-format";
import type { EntrainementDetail, Mesure, Methode } from "@/features/ia/lib/ia-types";

import { CalibrationIa } from "./CalibrationIa";
import { CourbeApprentissage } from "./CourbeApprentissage";
import { ErreursIa } from "./ErreursIa";
import { PoidsAppris } from "./PoidsAppris";

function Tuile({ label, valeur, aide, testid }: { label: string; valeur: string; aide?: string; testid?: string }) {
  return (
    <div className="min-w-0 border-t border-line pt-2.5" data-testid={testid}>
      <div className="text-sm text-muted">{label}</div>
      <div className="stat-value mt-1 text-[28px]!">{valeur}</div>
      {aide && <div className="mt-1 text-[13px] text-muted">{aide}</div>}
    </div>
  );
}

function Bloc({ titre, aide, children, testid }: { titre: string; aide?: string; children: React.ReactNode; testid?: string }) {
  return (
    <section className="panel p-5" data-testid={testid} aria-label={titre}>
      <h2 className="font-display text-lg font-bold text-ink">{titre}</h2>
      {aide && <p className="mt-1 max-w-3xl text-xs text-muted">{aide}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Le nouveau modele face au modele actif d'alors : la regle de securite du reentrainement automatique. */
function FaceAuModeleActif({ detail }: { detail: EntrainementDetail }) {
  const d = detail.decision!;
  const b = badgeDecision(d)!;
  const c = d.comparaison;
  return (
    <Bloc titre="Face au modèle actif" testid="decision-ia"
      aide="Un nouveau modèle ne remplace l'actif que s'il fait au moins aussi bien sur des semaines que l'actif n'avait pas vues : le nouveau les a prédites en marche avant, l'actif avec ses réglages figés.">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`badge text-[10px] ${b.ton === "ok" ? "badge-accent" : b.ton === "non" ? "badge-amber" : ""}`}>{b.texte}</span>
        <span className="badge text-[10px]">{detail.declencheur === "auto" ? "Réentraînement automatique" : "Lancement manuel"}</span>
      </div>
      <p className="mt-2 text-sm text-ink" data-testid="decision-raison">{d.raison}</p>
      {detail.declencheur === "manuel" && d.action === "remplace" && !d.appliquee && (
        <p className="mt-1 text-xs text-muted">Un lancement manuel n'active jamais le modèle : c'est à vous de l'activer.</p>
      )}
      {c && (
        <div className="mt-3 overflow-x-auto">
          <table className="table-fm">
            <thead><tr><th>Modèle</th><th className="text-right">Titulaires prédits</th><th className="text-right">Postes exacts</th><th className="text-right">Perte (plus bas = mieux)</th></tr></thead>
            <tbody>
              <tr className="is-mine"><td className="font-semibold text-ink">Nouveau modèle</td><td className="text-right font-mono">{pct(c.nouveau.onze)}</td><td className="text-right font-mono">{pct(c.nouveau.postes)}</td><td className="text-right font-mono">{nombre(c.nouveau.perte, 3)}</td></tr>
              <tr><td className="text-muted">{c.actif.nom} (actif)</td><td className="text-right font-mono text-muted">{pct(c.ancien.onze)}</td><td className="text-right font-mono text-muted">{pct(c.ancien.postes)}</td><td className="text-right font-mono text-muted">{nombre(c.ancien.perte, 3)}</td></tr>
            </tbody>
          </table>
          <p className="mt-2 text-xs text-faint">{c.feuilles} feuilles sur {c.semaines} semaine{c.semaines > 1 ? "s" : ""}, à partir de la {c.depuis.charAt(0).toLowerCase() + c.depuis.slice(1)}.</p>
        </div>
      )}
    </Bloc>
  );
}

export function ResultatIa({ detail }: { detail: EntrainementDetail }) {
  const [mesure, setMesure] = useState<Mesure>("onze");
  const r = detail.resultat;
  if (!r) return null;

  const g = r.global;
  const ref = meilleureReference(g);
  const v = verdict(r);
  const lignesT = lignesDePoids(detail.catalogue.titularisation, r.poids.titularisation, detail.poidsInitiaux.titularisation);
  const lignesN = lignesDePoids(detail.catalogue.numeros, r.poids.numeros, detail.poidsInitiaux.numeros);
  const lignesS = lignesDePoids(detail.catalogue.systeme, r.poids.systeme, detail.poidsInitiaux.systeme);
  const lignesScore = lignesDePoids(detail.catalogue.score ?? [], r.poids.score ?? null, detail.poidsInitiaux.score ?? null);
  const meilleur = (cle: "onze" | "postes", source: typeof g): Methode | null => {
    const candidats = METHODES.filter((m) => source[m][cle] !== null);
    return candidats.length ? candidats.reduce((a, b) => ((source[b][cle] ?? 0) > (source[a][cle] ?? 0) ? b : a)) : null;
  };
  const nomSaison = (id: string) => r.saisons?.[id] ?? "Saison";
  const iconeVerdict = v.ton === "bon" ? CheckCircle2 : v.ton === "mauvais" ? AlertTriangle : Info;
  const Icone = iconeVerdict;

  return (
    <div className="space-y-6" data-testid="resultat-ia">
      <div className={`panel flex items-start gap-3 p-4 ${v.ton === "bon" ? "border-win/40" : v.ton === "mauvais" ? "border-danger/40" : ""}`} role="status" data-testid="verdict-ia">
        <Icone size={18} aria-hidden className={`mt-0.5 shrink-0 ${v.ton === "bon" ? "text-win" : v.ton === "mauvais" ? "text-danger" : "text-muted"}`} />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">{v.texte}</p>
          <p className="mt-1 text-xs text-muted">
            Entraîné en {dureeFr(r.dureeMs)} sur {r.donnees.feuilles} feuilles d'équipe ({r.donnees.etapes} semaines, {r.donnees.equipes} équipes
            {r.donnees.premiere && r.donnees.derniere ? `, du ${r.donnees.premiere} au ${r.donnees.derniere}` : ""}).
            Réglages retenus : {libelleHyper(r.hyper)}.
          </p>
          {r.alertes.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-xs text-amber">
              {r.alertes.map((a) => <li key={a}>{a}</li>)}
            </ul>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tuile testid="kpi-onze" label="Titulaires bien prédits" valeur={pct(g.modele.onze)}
          aide={ref ? `${ecartPoints(g.modele.onze, ref.onze)} face au meilleur repère (${LIBELLE_METHODE[ref.methode].toLowerCase()})` : undefined} />
        <Tuile testid="kpi-postes" label="Postes exacts" valeur={pct(g.modele.postes)}
          aide={g.modele.nPostes > 0 ? `Sur ${g.modele.nPostes} feuilles aux numéros lisibles` : "Numéros non lisibles"} />
        <Tuile testid="kpi-parfaits" label="Onzes parfaits" valeur={`${g.modele.parfaits}`}
          aide={`sur ${g.modele.n} compositions prédites`} />
        <Tuile testid="kpi-nouveaux" label="Joueurs jamais vus" valeur={pct(r.nouveaux)}
          aide="des titulaires réels étaient inconnus de leur équipe : imprévisibles" />
      </div>

      {detail.decision && <FaceAuModeleActif detail={detail} />}

      <Bloc titre="Comparaison avec des méthodes simples" testid="comparaison-ia"
        aide="Sur exactement les mêmes matchs. 'Titulaires' : part des 11 titulaires réels prédits. 'Postes' : part des 11 couples (numéro, joueur) exacts.">
        <div className="overflow-x-auto">
          <table className="table-fm">
            <thead>
              <tr><th>Méthode</th><th className="text-right">Titulaires</th><th className="text-right">Titulaires, dernières semaines</th><th className="text-right">Postes</th><th className="text-right">Onzes parfaits</th></tr>
            </thead>
            <tbody>
              {METHODES.map((m) => (
                <tr key={m} className={m === "modele" ? "is-mine" : ""} data-testid={`methode-${m}`}>
                  <td className={m === "modele" ? "font-semibold text-ink" : "text-muted"}>{LIBELLE_METHODE[m]}</td>
                  <td className={`text-right font-mono ${meilleur("onze", g) === m ? "font-bold text-ink" : "text-muted"}`}>{pct(g[m].onze)}</td>
                  <td className={`text-right font-mono ${meilleur("onze", r.recent) === m ? "font-bold text-ink" : "text-muted"}`}>{pct(r.recent[m].onze)}</td>
                  <td className={`text-right font-mono ${meilleur("postes", g) === m ? "font-bold text-ink" : "text-muted"}`}>{pct(g[m].postes)}</td>
                  <td className="text-right font-mono text-muted">{g[m].parfaits}/{g[m].n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Bloc>

      <Bloc titre="Courbe d'apprentissage" testid="courbe-ia"
        aide="Chaque semaine est prédite avant d'être découverte, avec ce que l'IA avait appris des semaines précédentes. Plus la courbe de l'IA monte, plus elle apprend.">
        <div className="mb-3 flex gap-2" role="group" aria-label="Mesure affichée">
          {([["onze", "Titulaires prédits"], ["postes", "Postes exacts"]] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={mesure === id} onClick={() => setMesure(id)}
              className={`btn text-xs ${mesure === id ? "btn-accent" : ""}`}>{label}</button>
          ))}
        </div>
        <CourbeApprentissage courbe={r.courbe} mesure={mesure} />
      </Bloc>

      {Object.keys(r.parSaison).length > 1 && (
        <Bloc titre="Par saison" aide="La précision de chaque méthode, saison par saison (la première saison souffre du démarrage à froid).">
          <div className="overflow-x-auto">
            <table className="table-fm">
              <thead><tr><th>Saison</th><th className="text-right">Prédictions</th>{METHODES.map((m) => <th key={m} className="text-right">{LIBELLE_METHODE_COURT[m]}</th>)}</tr></thead>
              <tbody>
                {Object.entries(r.parSaison).map(([id, notes]) => (
                  <tr key={id}>
                    <td className="font-semibold text-ink">{nomSaison(id)}</td>
                    <td className="text-right font-mono text-muted">{notes.modele.n}</td>
                    {METHODES.map((m) => <td key={m} className={`text-right font-mono ${meilleur("onze", notes) === m ? "font-bold text-ink" : "text-muted"}`}>{pct(notes[m].onze)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Bloc>
      )}

      <Bloc titre="Ce que l'IA a appris" testid="poids-ia"
        aide="Le poids de chaque indice dans sa décision. Elle part des réglages du moteur à règles et les corrige à chaque semaine, d'après ses erreurs.">
        <div className="grid gap-8 lg:grid-cols-2">
          <PoidsAppris titre="Qui est titulaire ?" lignes={lignesT} />
          <div className="space-y-8">
            <PoidsAppris titre="Quel numéro (quel poste) ?" lignes={lignesN} />
            {lignesS.length > 0 && <PoidsAppris titre="Quel dispositif ?" lignes={lignesS} />}
          </div>
        </div>
      </Bloc>

      <Bloc titre="Ses probabilités sont-elles justes ?" testid="calibration-ia"
        aide="Quand l'IA annonce 70 % de chances qu'un joueur commence, il commence bien environ 7 fois sur 10 ? Deux barres de même hauteur : le modèle est bien calibre.">
        <CalibrationIa bandes={r.calibration} />
      </Bloc>

      <Bloc titre="Dispositif (4-4-2, 4-3-3...)" testid="systeme-ia"
        aide="Appris seulement sur les matchs dont le staff a saisi le dispositif : la FMI ne le donne pas.">
        {r.systeme ? (
          <div className="overflow-x-auto">
            <table className="table-fm">
              <thead><tr><th>Méthode</th><th className="text-right">Bon dispositif</th><th className="text-right">Dans les 3 premiers</th><th className="text-right">Bonne défense (a 4, a 3...)</th></tr></thead>
              <tbody>
                {([["modele", "Modèle appris"], ["moteur", "Moteur à règles actuel"], ["dernier", "Dernier dispositif saisi"], ["frequent", "Le plus courant"]] as const).map(([k, label]) => (
                  <tr key={k}>
                    <td className={k === "modele" ? "font-semibold text-ink" : "text-muted"}>{label}</td>
                    <td className="text-right font-mono">{pct(r.systeme![k].top1)}</td>
                    <td className="text-right font-mono">{pct(r.systeme![k].top3)}</td>
                    <td className="text-right font-mono">{pct(r.systeme![k].defense)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-faint">Sur {r.systeme.n} matchs dont le dispositif est saisi.</p>
            <p className="mt-1 text-xs" data-testid="systeme-retenu">
              {r.poids.systemeRetenu
                ? <span className="text-win">Retenu : a fait au moins aussi bien que le moteur à règles, il choisit le dispositif probable quand ce modèle est actif.</span>
                : <span className="text-amber">Non retenu : pas assez de dispositifs saisis, ou moins bon que le moteur à règles. Le dispositif probable reste calculé par le moteur à règles.</span>}
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted">Aucun dispositif saisi par le staff sur les matchs de la base : le modèle de dispositif n'a rien pu apprendre. Saisissez les dispositifs sur les fiches de match pour l'entraîner.</p>
        )}
      </Bloc>

      <Bloc titre="Score des matchs" testid="score-ia"
        aide="Les buts attendus de chaque équipe, appris sur les résultats passés, comparés au modèle de Poisson sur les moyennes de buts (celui du rapport pré-match) sur exactement les mêmes matchs.">
        {r.score ? (
          <div className="overflow-x-auto">
            <table className="table-fm">
              <thead><tr><th>Méthode</th><th className="text-right">Perte (plus bas = mieux)</th><th className="text-right">Bon vainqueur ou nul</th><th className="text-right">Écart moyen (buts)</th></tr></thead>
              <tbody>
                {([["modele", "Score appris par l'IA"], ["poisson", "Modèle de Poisson (moyennes)"]] as const).map(([k, label]) => (
                  <tr key={k}>
                    <td className={k === "modele" ? "font-semibold text-ink" : "text-muted"}>{label}</td>
                    <td className="text-right font-mono">{nombre(r.score![k].perte, 3)}</td>
                    <td className="text-right font-mono">{pct(r.score![k].issue)}</td>
                    <td className="text-right font-mono">{nombre(r.score![k].ecart, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-faint">Sur {r.score.n} matchs dont les deux équipes avaient assez d'historique.</p>
            <p className="mt-1 text-xs" data-testid="score-retenu">
              {r.score.retenu
                ? <span className="text-win">Retenu : a fait au moins aussi bien que le modèle de Poisson, il donne le score du rapport pré-match et le classement prédit quand ce modèle est actif.</span>
                : <span className="text-amber">Non retenu : pas assez de matchs comparés, ou moins bon que le modèle de Poisson. Le rapport pré-match garde le modèle de Poisson.</span>}
            </p>
            {lignesScore.length > 0 && <div className="mt-6"><PoidsAppris titre="Quels buts ?" lignes={lignesScore} /></div>}
          </div>
        ) : (
          <p className="text-sm text-muted">Pas assez de matchs avec un score connu pour apprendre : le rapport pré-match garde le modèle de Poisson.</p>
        )}
      </Bloc>

      <Bloc titre="Ou l'IA se trompe" testid="erreurs-ia"
        aide="Les erreurs notées pendant l'entraînement : les compositions les plus ratées, et les joueurs que l'IA a le plus de mal à lire.">
        <ErreursIa pires={r.pires} difficiles={r.difficiles} />
      </Bloc>

      {(r.parEquipe?.length ?? 0) > 0 && (
        <Bloc titre="Équipes les moins bien servies" testid="groupes-ia"
          aide="Part des titulaires bien prédits par équipe et par catégorie, face à la meilleure méthode simple sur les mêmes matchs. Un écart négatif : l'IA fait moins bien qu'une règle simple pour cette équipe.">
          <div className="grid gap-6 lg:grid-cols-2">
            {[{ titre: "Par équipe", lignes: r.parEquipe! }, { titre: "Par catégorie", lignes: r.parCategorie ?? [] }].map((g) => (
              <section key={g.titre} aria-label={g.titre}>
                <h3 className="mb-2 text-sm font-semibold text-ink">{g.titre}</h3>
                <ul className="divide-y divide-line">
                  {g.lignes.slice(0, 8).map((l) => (
                    <li key={l.nom} className="flex items-baseline justify-between gap-3 py-2 text-sm first:pt-0" data-testid="groupe-ia">
                      <span className="min-w-0 truncate font-semibold text-ink">{l.nom}</span>
                      <span className="shrink-0 text-right text-xs text-muted">
                        {pct(l.modele, 0)} <span className="text-faint">· {l.n} compos</span>
                        {l.ecart !== null && (
                          <span className={`ml-2 font-mono ${l.ecart < 0 ? "text-danger" : "text-win"}`}>{l.ecart >= 0 ? "+" : ""}{(l.ecart * 100).toFixed(0)} pts</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </Bloc>
      )}

      <Bloc titre="Réglages essayes" testid="essais-ia"
        aide="Chaque combinaison a été jouée sur toute la période ; la perte mesure la justesse des probabilités (plus bas = mieux). Le meilleur est retenu.">
        <div className="overflow-x-auto">
          <table className="table-fm">
            <thead><tr><th>Historique relu</th><th className="text-right">Prudence</th><th className="text-right">Oubli</th><th className="text-right">Perte</th><th className="text-right">Titulaires</th></tr></thead>
            <tbody>
              {r.essais.map((e, i) => (
                <tr key={i} className={i === 0 ? "is-mine" : ""}>
                  <td className={i === 0 ? "font-semibold text-ink" : "text-muted"}>{e.hyper.fenetre} matchs{i === 0 ? " (retenu)" : ""}</td>
                  <td className="text-right font-mono text-muted">{nombre(e.hyper.l2, e.hyper.l2 < 1 ? 1 : 0)}</td>
                  <td className="text-right font-mono text-muted">{e.hyper.demiVie ? `${e.hyper.demiVie} sem.` : "aucun"}</td>
                  <td className="text-right font-mono">{nombre(e.perte, 3)}</td>
                  <td className="text-right font-mono">{pct(e.onze)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Bloc>

      <Bloc titre="Données utilisées" testid="donnees-ia">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
          {([
            ["Matchs lus", r.donnees.matchsLus], ["Feuilles d'équipe", r.donnees.feuilles], ["Semaines", r.donnees.etapes], ["Équipes", r.donnees.equipes],
            ["Matchs sans date", r.donnees.ecartes.sansDate], ["Matchs sans feuille", r.donnees.ecartes.sansFeuille],
            ["Feuilles incomplètes", r.donnees.ecartes.feuilleIncomplete], ["Premières feuilles (sans historique)", r.sansHistorique],
          ] as const).map(([label, valeur]) => (
            <div key={label}><dt className="text-xs text-faint">{label}</dt><dd className="font-mono text-ink">{valeur}</dd></div>
          ))}
        </dl>
      </Bloc>
    </div>
  );
}
