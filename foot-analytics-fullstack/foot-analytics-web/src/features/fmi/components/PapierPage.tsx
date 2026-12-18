// src/features/fmi/components/PapierPage.tsx
"use client";

// Saisie d'une feuille de match PAPIER (issue #135).
// La photo est montrée à côté du formulaire depuis une adresse locale du navigateur : elle n'est ni envoyée, ni stockée, ni lue
// par un service externe. Le formulaire reprend la disposition de la feuille ; chaque champ est saisi et relu par la personne.
// Rien n'est gardé en brouillon (ni stockage local, ni adresse) : les noms de joueurs mineurs ne restent que dans cette page.

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ImageUp, RotateCw, ScanText, ZoomIn, ZoomOut } from "lucide-react";

import { api } from "@/shared/lib/api";
import { useFeedback } from "@/shared/lib/feedback-context";
import { DatePicker } from "@/shared/ui/DatePicker";
import { Select } from "@/shared/ui/Select";
import { appliquerLecture, lirePhoto } from "@/features/fmi/lib/ocr-feuille";
import { reprendrePhoto } from "@/features/fmi/lib/photo-papier";
import {
  avertissements, erreursBloquantes, formulaireVide, NB_TITULAIRES, versCorps,
  type Carton, type FormulairePapier, type LigneJoueur,
} from "@/features/fmi/lib/feuille-papier";

const CARTONS = [{ valeur: "", libelle: "—" }, { valeur: "jaune", libelle: "Jaune" }, { valeur: "rouge", libelle: "Rouge" }];
const FONCTIONS = [{ valeur: "E", libelle: "Éducateur" }, { valeur: "D", libelle: "Dirigeant" }, { valeur: "M", libelle: "Médical" }, { valeur: "R", libelle: "Responsable" }];
const ROLES = { centre: "Arbitre central", assistant1: "Assistant 1", assistant2: "Assistant 2" } as const;

export default function PapierPage() {
  const { notifier } = useFeedback();
  const [f, setF] = useState<FormulairePapier>(formulaireVide);
  const [sale, setSale] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [resultat, setResultat] = useState<{ matchId: string; reimport: boolean; avertissements: string[] } | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [angle, setAngle] = useState(0);
  const fichier = useRef<HTMLInputElement>(null);
  const image = useRef<File | null>(null);
  const [lecture, setLecture] = useState<{ etat: "attente" | "en_cours" | "fait" | "echec"; pourcent: number; nb: number }>({ etat: "attente", pourcent: 0, nb: 0 });

  const bloquantes = useMemo(() => erreursBloquantes(f), [f]);
  const alertes = useMemo(() => avertissements(f), [f]);

  // Adresse locale de la photo : liberee au changement et au demontage.
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo); }, [photo]);
  useEffect(() => () => { image.current = null; }, []);
  // Quitter la page perd la saisie : on prévient tant qu'elle n'est pas envoyée.
  useEffect(() => {
    if (!sale) return;
    const avant = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", avant);
    return () => window.removeEventListener("beforeunload", avant);
  }, [sale]);

  function maj(fn: (c: FormulairePapier) => void) {
    setF((prev) => { const c = structuredClone(prev); fn(c); return c; });
    setSale(true);
  }

  function afficher(fi: File) {
    image.current = fi;
    setPhoto(URL.createObjectURL(fi));
    setZoom(1); setAngle(0);
    setLecture({ etat: "attente", pourcent: 0, nb: 0 });
  }

  function choisirPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const fi = e.target.files?.[0];
    if (!fi) return;
    if (!fi.type.startsWith("image/")) { notifier.erreur("Choisissez une image (photo ou scan de la feuille)."); return; }
    afficher(fi);
  }

  // Photo deposee sur la page d'import : reprise en memoire, puis lue automatiquement.
  useEffect(() => {
    const fi = reprendrePhoto();
    if (fi) { afficher(fi); void lire(fi); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lecture automatique (dans le navigateur, sans envoi) : elle pre-remplit, les champs restent a relire.
  async function lire(fi: File | null = image.current) {
    if (!fi) return;
    setLecture({ etat: "en_cours", pourcent: 0, nb: 0 });
    try {
      const l = await lirePhoto(fi, (pourcent) => setLecture((x) => ({ ...x, pourcent })));
      setF((prev) => appliquerLecture(prev, l));
      setSale(true);
      setLecture({ etat: "fait", pourcent: 100, nb: l.nbJoueurs });
    } catch {
      setLecture({ etat: "echec", pourcent: 0, nb: 0 });
    }
  }

  async function envoyer() {
    if (bloquantes.length) { notifier.erreur(bloquantes[0]); return; }
    setEnvoi(true);
    try {
      const r = await api.importerFeuillePapier(versCorps(f));
      setResultat({ matchId: r.matchId, reimport: r.reimport, avertissements: r.avertissements ?? [] });
      setSale(false);
      setF(formulaireVide());
    } catch (e: any) {
      notifier.erreur(e?.message ?? "Import impossible");
    } finally {
      setEnvoi(false);
    }
  }

  const champ = (libelle: string, k: keyof FormulairePapier, extra?: { className?: string }) => (
    <label className={`block ${extra?.className ?? ""}`}>
      <span className="text-xs text-muted">{libelle}</span>
      <input className="inp w-full" value={f[k] as string} onChange={(e) => maj((c) => { (c[k] as string) = e.target.value; })} />
    </label>
  );

  const tableau = (cote: "recevante" | "visiteuse", titre: string) => (
    <section className="card p-3 space-y-2" data-testid={`papier-${cote}`}>
      <h2 className="font-display font-semibold text-ink">{titre || (cote === "recevante" ? "Équipe recevante" : "Équipe visiteuse")}</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-muted"><th>N°</th><th>Licence</th><th>Nom</th><th>Prénom</th><th>Cap.</th><th>Blessé</th><th>Carton</th><th>Min.</th></tr>
          </thead>
          <tbody>
            {f[cote].map((l: LigneJoueur, i) => {
              const set = (fn: (x: LigneJoueur) => void) => maj((c) => fn(c[cote][i]));
              return (
                <tr key={i} className={i === NB_TITULAIRES ? "border-t border-line" : ""}>
                  <td><input className="inp w-12" aria-label={`Numéro ligne ${i + 1}`} value={l.numero} onChange={(e) => set((x) => { x.numero = e.target.value; })} /></td>
                  <td><input className="inp w-28" aria-label={`Licence ligne ${i + 1}`} inputMode="numeric" value={l.licence} onChange={(e) => set((x) => { x.licence = e.target.value; })} /></td>
                  <td><input className="inp w-36" aria-label={`Nom ligne ${i + 1}`} value={l.nom} onChange={(e) => set((x) => { x.nom = e.target.value; })} /></td>
                  <td><input className="inp w-32" aria-label={`Prénom ligne ${i + 1}`} value={l.prenom} onChange={(e) => set((x) => { x.prenom = e.target.value; })} /></td>
                  <td><input type="checkbox" aria-label={`Capitaine ligne ${i + 1}`} checked={l.capitaine} onChange={(e) => set((x) => { x.capitaine = e.target.checked; })} /></td>
                  <td><input type="checkbox" aria-label={`Blessé ligne ${i + 1}`} checked={l.blesse} onChange={(e) => set((x) => { x.blesse = e.target.checked; })} /></td>
                  <td><Select valeur={l.carton} options={CARTONS} ariaLabel={`Carton ligne ${i + 1}`} onChange={(v) => set((x) => { x.carton = v as Carton; })} /></td>
                  <td><input className="inp w-12" aria-label={`Minute ligne ${i + 1}`} inputMode="numeric" value={l.minute} onChange={(e) => set((x) => { x.minute = e.target.value; })} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">Les {NB_TITULAIRES} premières lignes sont les titulaires, les suivantes les remplaçants. « Blessé » : seul le fait est retenu, jamais le type de blessure.</p>
    </section>
  );

  const bancBloc = (cote: "bancRecevant" | "bancVisiteur", titre: string) => (
    <section className="card p-3 space-y-2">
      <h3 className="text-sm font-semibold text-ink">{titre}</h3>
      {f[cote].map((m, i) => (
        <div key={i} className="flex gap-2 flex-wrap">
          <input className="inp flex-1 min-w-40" aria-label={`Nom encadrant ${i + 1}`} placeholder="Nom Prénom" value={m.nomComplet} onChange={(e) => maj((c) => { c[cote][i].nomComplet = e.target.value; })} />
          <input className="inp w-28" aria-label={`Licence encadrant ${i + 1}`} inputMode="numeric" placeholder="Licence" value={m.licence} onChange={(e) => maj((c) => { c[cote][i].licence = e.target.value; })} />
          <Select valeur={m.fonction} options={FONCTIONS} ariaLabel="Fonction" onChange={(v) => maj((c) => { c[cote][i].fonction = v as "D" | "E" | "M" | "R"; })} />
        </div>
      ))}
      {f[cote].length < 3 && (
        <button type="button" className="btn text-xs" onClick={() => maj((c) => { c[cote].push({ nomComplet: "", licence: "", fonction: "E" }); })}>Ajouter un encadrant</button>
      )}
    </section>
  );

  if (resultat) {
    return (
      <div className="space-y-4 fade-up" data-testid="papier-resultat">
        <h1 className="font-display text-2xl font-bold text-ink">{resultat.reimport ? "Feuille mise à jour" : "Feuille importée"}</h1>
        {resultat.avertissements.length > 0 && (
          <ul className="list-disc pl-5 text-sm text-muted">{resultat.avertissements.map((a) => <li key={a}>{a}</li>)}</ul>
        )}
        <div className="flex gap-2">
          <Link className="btn btn-primary" href={`/matchs/${resultat.matchId}`}>Voir le match</Link>
          <button className="btn" onClick={() => setResultat(null)}>Saisir une autre feuille</button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 fade-up">
      <header>
        <div className="h-section">Feuilles de match</div>
        <h1 className="font-display text-2xl font-bold text-ink">Feuille papier</h1>
        <p className="text-sm text-muted max-w-3xl">
          Affichez la photo de la feuille à côté du formulaire et recopiez-la. La photo est lue dans votre navigateur pour pré-remplir le formulaire : elle n&apos;est ni envoyée ni conservée.
          Seuls les champs saisis ci-dessous sont enregistrés, comme pour une feuille FMI numérique. <Link className="underline" href="/import">Retour à l&apos;import</Link>
        </p>
      </header>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <aside className="card p-3 space-y-2 xl:sticky xl:top-4 self-start" data-testid="papier-photo">
          <div className="flex items-center gap-2">
            <button type="button" className="btn text-xs" onClick={() => fichier.current?.click()}><ImageUp size={14} /> Afficher une photo</button>
            <input ref={fichier} type="file" accept="image/*" className="hidden" onChange={choisirPhoto} data-testid="papier-fichier" />
            <button type="button" className="btn text-xs" disabled={!photo || lecture.etat === "en_cours"} onClick={() => void lire()} data-testid="papier-lire"><ScanText size={14} /> Lire la photo</button>
            <button type="button" className="btn text-xs" aria-label="Agrandir" onClick={() => setZoom((z) => Math.min(4, z + 0.25))}><ZoomIn size={14} /></button>
            <button type="button" className="btn text-xs" aria-label="Réduire" onClick={() => setZoom((z) => Math.max(0.25, z - 0.25))}><ZoomOut size={14} /></button>
            <button type="button" className="btn text-xs" aria-label="Pivoter" onClick={() => setAngle((a) => (a + 90) % 360)}><RotateCw size={14} /></button>
          </div>
          {lecture.etat === "en_cours" && <p className="text-xs text-muted" role="status">Lecture de la photo… {lecture.pourcent} %</p>}
          {lecture.etat === "fait" && (
            <p className="text-xs text-muted" role="status" data-testid="papier-lecture-faite">
              Lecture terminée : {lecture.nb} joueur(s) reconnu(s). L&apos;écriture à la main est souvent mal lue : relisez chaque champ, et vérifiez que chaque joueur est dans la bonne équipe.
            </p>
          )}
          {lecture.etat === "echec" && <p className="text-xs text-red-600" role="alert">La lecture automatique a échoué : saisissez la feuille à la main.</p>}
          <div className="overflow-auto max-h-[70vh] rounded border border-line bg-surface">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="Feuille de match papier" style={{ transform: `rotate(${angle}deg) scale(${zoom})`, transformOrigin: "top left" }} className="max-w-none" />
            ) : (
              <p className="p-6 text-sm text-muted">Aucune photo affichée.</p>
            )}
          </div>
        </aside>

        <div className="space-y-4">
          <section className="card p-3 grid gap-3 sm:grid-cols-3">
            {champ("Numéro de match", "numeroMatch")}
            <label className="block"><span className="text-xs text-muted">Date</span><DatePicker valeur={f.date} onChange={(v) => maj((c) => { c.date = v; })} ariaLabel="Date du match" /></label>
            {champ("Heure (HH:MM)", "heure")}
            {champ("Compétition", "competition", { className: "sm:col-span-2" })}
            {champ("Poule", "poule")}
            {champ("Journée", "journee")}
            {champ("Terrain", "terrain", { className: "sm:col-span-2" })}
            {champ("Équipe recevante", "equipeRecevante")}
            {champ("Équipe visiteuse", "equipeVisiteuse")}
            {champ("Score recevant", "scoreRecevant")}
            {champ("Score visiteur", "scoreVisiteur")}
          </section>

          {tableau("recevante", f.equipeRecevante)}
          {bancBloc("bancRecevant", "Encadrement recevant")}
          {tableau("visiteuse", f.equipeVisiteuse)}
          {bancBloc("bancVisiteur", "Encadrement visiteur")}

          <section className="card p-3 space-y-2">
            <h3 className="text-sm font-semibold text-ink">Arbitres</h3>
            {f.officiels.map((o, i) => (
              <div key={o.role} className="flex gap-2 flex-wrap items-center">
                <span className="w-32 text-xs text-muted">{ROLES[o.role]}</span>
                <input className="inp flex-1 min-w-40" aria-label={`Nom ${ROLES[o.role]}`} placeholder="Nom Prénom" value={o.nomComplet} onChange={(e) => maj((c) => { c.officiels[i].nomComplet = e.target.value; })} />
                <input className="inp w-28" aria-label={`Licence ${ROLES[o.role]}`} inputMode="numeric" placeholder="Licence" value={o.licence} onChange={(e) => maj((c) => { c.officiels[i].licence = e.target.value; })} />
              </div>
            ))}
          </section>

          {(bloquantes.length > 0 || alertes.length > 0) && sale && (
            <ul className="text-sm space-y-1" data-testid="papier-controles">
              {bloquantes.map((b) => <li key={b} className="text-red-600">{b}</li>)}
              {alertes.map((a) => <li key={a} className="text-muted">À relire : {a}</li>)}
            </ul>
          )}

          <div className="flex justify-end">
            <button className="btn btn-primary" disabled={envoi || bloquantes.length > 0} onClick={envoyer} data-testid="papier-envoyer">
              {envoi ? "Import…" : "Importer la feuille"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
