"use client";
// src/features/exercices/components/ExerciceEditeur.tsx
//
// La fiche d'un exercice : le schema en grand en haut, puis le nom, les categories, les themes, le materiel calcule, les
// criteres mesurables (duree, joueurs, terrain, intensite) et les textes (objectif, consignes, variantes, points
// d'attention). Un exemple fourni ou l'exercice d'un collegue s'affiche en lecture seule : on le duplique pour le modifier.

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Copy, Save, Trash2 } from "lucide-react";

import { api, messageApi } from "@/shared/lib/api";
import { useOwnClubId } from "@/features/equipes/lib/own-club-context";
import { useFeedback } from "@/shared/lib/feedback-context";

import type { ElementSchema, EnregistrerExercice, Exercice, ReferentielExercices } from "../lib/exercice-types";
import { basculer, basculerFamille } from "../lib/filtres";
import { niveauIntensite } from "../lib/niveaux";
import { ChoixThemes } from "./ChoixThemes";
import { EditeurSchema } from "./EditeurSchema";
import { MaterielPanneau } from "./MaterielPanneau";

interface Props {
  /** Absent : creation. */
  exercice?: Exercice;
  referentiel: ReferentielExercices;
}

const champ = "block text-[11px] font-semibold uppercase tracking-wider text-faint mb-1.5";

export function ExerciceEditeur({ exercice, referentiel }: Props) {
  const router = useRouter();
  const { notifier, confirmer } = useFeedback();
  const clubId = useOwnClubId();
  const lectureSeule = !!exercice && !exercice.modifiable;

  const [nom, setNom] = useState(exercice?.nom ?? "");
  const [categories, setCategories] = useState<Set<string>>(new Set(exercice?.categories ?? ["Seniors"]));
  const [themes, setThemes] = useState<Set<string>>(new Set(exercice?.themes ?? []));
  const [dureeMin, setDureeMin] = useState(exercice?.dureeMin ?? 15);
  const [nbJoueurs, setNbJoueurs] = useState(exercice?.nbJoueurs ?? 12);
  const [rpe, setRpe] = useState(exercice?.rpe ?? 6);
  const [terrain, setTerrain] = useState(exercice?.terrain ?? "");
  const [objectif, setObjectif] = useState(exercice?.objectif ?? "");
  const [consignes, setConsignes] = useState(exercice?.consignes ?? "");
  const [variantes, setVariantes] = useState(exercice?.variantes ?? "");
  const [pointsAttention, setPointsAttention] = useState(exercice?.pointsAttention ?? "");
  const [schema, setSchema] = useState<ElementSchema[]>(exercice?.schema ?? []);
  const [extras, setExtras] = useState<string[]>(exercice?.materielManuel ?? []);
  const [envoi, setEnvoi] = useState(false);

  const niveau = niveauIntensite(rpe);
  const problemes = useMemo(() => {
    const p: string[] = [];
    if (!nom.trim()) p.push("Donne un nom à l'exercice.");
    if (themes.size === 0) p.push("Choisis au moins un thème.");
    if (categories.size === 0) p.push("Choisis au moins une catégorie.");
    if (!(dureeMin >= 1 && dureeMin <= 240)) p.push("La durée va de 1 à 240 minutes.");
    if (!(nbJoueurs >= 1 && nbJoueurs <= 60)) p.push("Le nombre de joueurs va de 1 à 60.");
    return p;
  }, [nom, themes, categories, dureeMin, nbJoueurs]);

  const corps = (): EnregistrerExercice => ({
    nom: nom.trim(), themes: [...themes], categories: referentiel.categories.filter((c) => categories.has(c)), dureeMin, nbJoueurs, rpe, terrain: terrain || undefined,
    objectif, consignes, variantes, pointsAttention, schema, materielManuel: extras,
  });

  async function enregistrer() {
    if (problemes.length) return;
    setEnvoi(true);
    try {
      if (exercice) await api.modifierExercice(exercice.id, corps());
      // Le club du compte fait foi pour un coach ; un administrateur, lui, doit nommer le club (celui qu'il entraine dans l'app).
      else await api.creerExercice({ ...corps(), clubId: clubId || undefined });
      notifier.succes(exercice ? "Exercice enregistré." : "Exercice ajouté à la bibliothèque.");
      router.push("/entrainements/bibliotheque");
      router.refresh();
    } catch (e) {
      notifier.erreur(messageApi(e, "Enregistrement impossible."));
      setEnvoi(false);
    }
  }

  async function dupliquer() {
    if (!exercice) return;
    setEnvoi(true);
    try {
      const copie = await api.dupliquerExercice(exercice.id);
      notifier.succes("Copie ajoutée à la bibliothèque du club.");
      router.push(`/entrainements/bibliotheque/${copie.id}`);
      router.refresh();
    } catch (e) {
      notifier.erreur(messageApi(e, "Duplication impossible."));
      setEnvoi(false);
    }
  }

  async function supprimer() {
    if (!exercice) return;
    if (!(await confirmer({ titre: "Supprimer cet exercice ?", message: "Il disparaît de la bibliothèque du club pour tous les coachs.", danger: true }))) return;
    setEnvoi(true);
    try {
      await api.supprimerExercice(exercice.id);
      notifier.succes("Exercice supprimé.");
      router.push("/entrainements/bibliotheque");
      router.refresh();
    } catch (e) {
      notifier.erreur(messageApi(e, "Suppression impossible."));
      setEnvoi(false);
    }
  }

  const materiel = <MaterielPanneau schema={schema} extras={extras} onExtras={lectureSeule ? undefined : setExtras} />;

  return (
    <div className="space-y-5 fade-up">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/entrainements/bibliotheque" className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-ink"><ArrowLeft size={12} /> Retour à la bibliothèque</Link>
        {exercice && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={dupliquer} disabled={envoi}><Copy size={14} /> Dupliquer dans mon club</button>
            {exercice.modifiable && <button type="button" className="btn text-danger" onClick={supprimer} disabled={envoi}><Trash2 size={14} /> Supprimer</button>}
          </div>
        )}
      </div>

      <header>
        <h1 className="font-display text-2xl font-bold text-ink">{exercice ? exercice.nom : "Créer un exercice"}</h1>
        <p className="mt-1 text-sm text-muted">{exercice ? (exercice.exemple ? "Exemple fourni" : `Exercice du club${exercice.auteurNom ? ` · ${exercice.auteurNom}` : ""}`) : "Nouvel exercice"}</p>
      </header>

      {lectureSeule && (
        <p role="status" className="panel-inset border-l-2 border-amber p-3 text-sm text-ink">
          {exercice?.exemple ? "Exemple fourni avec l'app : il ne se modifie pas." : "Cet exercice est celui d'un collègue : seul son auteur le modifie."} Duplique-le dans ton club pour l'adapter.
        </p>
      )}

      <EditeurSchema valeur={schema} onChange={setSchema} lectureSeule={lectureSeule} titre={exercice ? `Schéma : ${exercice.nom}` : "Schéma du nouvel exercice"} lateral={materiel} />

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <div>
            <label htmlFor="ex-nom" className={champ}>Nom de l'exercice</label>
            <input id="ex-nom" className="inp w-full" value={nom} maxLength={120} disabled={lectureSeule} onChange={(e) => setNom(e.target.value)} />
          </div>
          <div>
            <span className={champ} id="ex-cats">Catégories concernées (plusieurs possibles)</span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby="ex-cats">
              {referentiel.categories.map((c) => {
                const actif = categories.has(c);
                return (
                  <button
                    key={c} type="button" aria-pressed={actif} disabled={lectureSeule} onClick={() => setCategories(basculer(categories, c))}
                    className={`min-h-8 rounded-full border px-3 py-1 text-xs font-medium disabled:cursor-default ${actif ? "border-transparent bg-accent/15 font-semibold text-accent" : "border-line bg-panel2 text-muted hover:border-accent/50"}`}
                  >{c}</button>
                );
              })}
            </div>
          </div>
          <div>
            <span className={champ}>Thèmes (plusieurs possibles)</span>
            <ChoixThemes
              familles={referentiel.familles} selection={themes} montrerChoix lectureSeule={lectureSeule}
              onBasculer={(id) => setThemes(basculer(themes, id))} onBasculerFamille={(f) => setThemes(basculerFamille(themes, f))}
            />
          </div>
          {materiel}
          <section className="panel space-y-3 p-4" aria-label="Critères mesurables">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="ex-duree" className={champ}>Durée (min)</label>
                <input id="ex-duree" type="number" min={1} max={240} className="inp w-full" value={dureeMin} disabled={lectureSeule} onChange={(e) => setDureeMin(Number(e.target.value))} />
              </div>
              <div>
                <label htmlFor="ex-joueurs" className={champ}>Joueurs</label>
                <input id="ex-joueurs" type="number" min={1} max={60} className="inp w-full" value={nbJoueurs} disabled={lectureSeule} onChange={(e) => setNbJoueurs(Number(e.target.value))} />
              </div>
              <div>
                <label htmlFor="ex-terrain" className={champ}>Dimensions du terrain</label>
                <input id="ex-terrain" className="inp w-full" value={terrain} maxLength={40} disabled={lectureSeule} placeholder="ex. 30 × 20 m" onChange={(e) => setTerrain(e.target.value)} />
                {!lectureSeule && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Dimensions courantes">
                    {referentiel.terrains.map((t) => (
                      <button key={t} type="button" onClick={() => setTerrain(t)} className="rounded-full border border-line px-2.5 py-0.5 text-[11px] text-muted hover:text-ink">{t}</button>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <label htmlFor="ex-rpe" className={champ}>Intensité visée : <span className="tabular-nums">{rpe}</span> / 10 · <span className={niveau.classe.replace(/px-2|rounded-full|bg-\S+/g, "").trim()}>{niveau.libelle}</span></label>
                <input id="ex-rpe" type="range" min={1} max={10} value={rpe} disabled={lectureSeule} onChange={(e) => setRpe(Number(e.target.value))} className="w-full accent-accentstrong" />
              </div>
            </div>
            <div className="flex items-baseline justify-between gap-3 border-t border-line pt-3">
              <span className="text-xs text-muted">Charge estimée de l'exercice (durée × intensité)</span>
              <span className="font-display text-2xl font-bold text-accent"><span className="tabular-nums" data-testid="charge-exercice">{dureeMin * rpe}</span> <span className="text-sm font-medium">UA</span></span>
            </div>
          </section>
        </div>

        <div className="min-w-0 space-y-4">
          {([
            ["ex-objectif", "Objectif", objectif, setObjectif, 3],
            ["ex-consignes", "Consignes", consignes, setConsignes, 6],
            ["ex-variantes", "Variantes", variantes, setVariantes, 3],
            ["ex-points", "Points d'attention", pointsAttention, setPointsAttention, 3],
          ] as const).map(([id, libelle, valeur, setter, lignes]) => (
            <div key={id}>
              <label htmlFor={id} className={champ}>{libelle}</label>
              <textarea id={id} className="inp w-full" rows={lignes} maxLength={2000} value={valeur} disabled={lectureSeule} onChange={(e) => setter(e.target.value)} />
            </div>
          ))}
          <p className="text-xs text-faint">Les photos et vidéos jointes arriveront dans une prochaine version.</p>

          {!lectureSeule && (
            <div className="space-y-2">
              {problemes.length > 0 && (
                <ul role="status" className="space-y-0.5 text-xs text-amber">{problemes.map((p) => <li key={p}>{p}</li>)}</ul>
              )}
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary" onClick={enregistrer} disabled={envoi || problemes.length > 0}><Save size={14} /> Enregistrer dans la bibliothèque</button>
                <Link href="/entrainements/bibliotheque" className="btn">Annuler</Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
