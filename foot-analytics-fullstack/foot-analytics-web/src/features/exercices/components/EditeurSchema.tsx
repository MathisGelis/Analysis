"use client";
// src/features/exercices/components/EditeurSchema.tsx
//
// Editeur du schema d'un exercice : on choisit un outil, on clique sur le terrain pour poser, on glisse un element pour le
// deplacer ; clic droit (ou appui long au doigt) sur un element : couleur d'un joueur, orientation d'un but, suppression.
// Gomme, annulation, plein ecran. Le terrain reste un composant controle : le parent possede la liste d'elements.

import { useCallback, useEffect, useRef, useState } from "react";
import { Eraser, Maximize2, Minimize2, Move, Undo2 } from "lucide-react";

import {
  ajouter, ANGLES, deplacer, estFleche, estOriente, nouvelElement, nouvelleFleche, orienter, recolorer, remplacer, retirer, MAX_ELEMENTS,
} from "../lib/edition-schema";
import { COULEURS_JOUEUR } from "../lib/couleurs";
import type { Angle, CouleurJoueur, ElementSchema, Fleche, TypeElement } from "../lib/exercice-types";
import { HAUTEUR_TERRAIN, LARGEUR_TERRAIN } from "../lib/exercice-types";
import { SchemaTerrain } from "./SchemaTerrain";

type Outil = "deplacer" | "gomme" | Fleche | Exclude<TypeElement, Fleche>;

const OUTILS_OBJETS: { id: Exclude<TypeElement, Fleche>; nom: string; icone: React.ReactNode }[] = [
  { id: "joueur", nom: "Joueur", icone: <circle cx="8" cy="8" r="5.5" fill="currentColor" /> },
  { id: "plot", nom: "Plot", icone: <path d="M8 2L14 13H2z" fill="#F59E0B" /> },
  { id: "jalon", nom: "Jalon", icone: <><rect x="7" y="1.5" width="2.5" height="12" fill="#F43F5E" /><rect x="5" y="13" width="6.5" height="1.6" fill="currentColor" /></> },
  { id: "cerceau", nom: "Cerceau", icone: <circle cx="8" cy="8" r="5" fill="none" stroke="#FDE047" strokeWidth="2.4" /> },
  { id: "mannequin", nom: "Mannequin", icone: <><circle cx="8" cy="3.5" r="2.4" fill="currentColor" /><rect x="5" y="6.5" width="6" height="7.5" rx="2" fill="currentColor" /></> },
  { id: "echelle", nom: "Échelle", icone: <><rect x="1.5" y="5" width="13" height="6" fill="none" stroke="#FDE047" strokeWidth="1.5" /><path d="M5 5v6M8 5v6M11 5v6" stroke="#FDE047" strokeWidth="1.2" /></> },
  { id: "but", nom: "But", icone: <rect x="1.5" y="4.5" width="13" height="7" rx="1" fill="none" stroke="currentColor" strokeWidth="1.6" /> },
  { id: "minibut", nom: "Mini-but", icone: <rect x="4" y="5.5" width="8" height="5" rx="1" fill="none" stroke="currentColor" strokeWidth="1.6" /> },
  { id: "ballon", nom: "Ballon", icone: <><circle cx="8" cy="8" r="5" fill="#fff" stroke="currentColor" strokeWidth="1.4" /><circle cx="8" cy="8" r="1.6" fill="currentColor" /></> },
];
const OUTILS_FLECHES: { id: Fleche; nom: string; pointille: boolean }[] = [
  { id: "passe", nom: "Passe", pointille: true },
  { id: "course", nom: "Course", pointille: false },
];

const AIDES: Record<Outil, string> = {
  deplacer: "Glisse un élément pour le déplacer. Clic droit (ou appui long) sur un élément pour changer sa couleur ou son orientation.",
  gomme: "Clique sur un élément pour le supprimer.",
  joueur: "Clique sur le terrain pour placer un joueur de la couleur choisie.",
  plot: "Clique pour poser un plot.",
  jalon: "Clique pour planter un jalon.",
  cerceau: "Clique pour poser un cerceau.",
  mannequin: "Clique pour placer un mannequin.",
  echelle: "Clique pour poser une échelle de rythme, orientée comme choisi.",
  but: "Clique pour poser un but, orienté comme choisi.",
  minibut: "Clique pour poser un mini-but, orienté comme choisi.",
  ballon: "Clique pour poser un ballon.",
  passe: "Passe : clique le départ, puis l'arrivée.",
  course: "Course : clique le départ, puis l'arrivée.",
};

const SEUIL_GLISSEMENT = 4;
const APPUI_LONG_MS = 550;

function TraitAngle({ angle }: { angle: Angle }) {
  const d = { 0: "M3 10H17", 90: "M10 3V17", 45: "M4 4L16 16", 135: "M16 4L4 16" }[angle];
  return <svg viewBox="0 0 20 20" className="h-5 w-5" aria-hidden><path d={d} stroke="currentColor" strokeWidth={3} strokeLinecap="round" /></svg>;
}

interface Props {
  valeur: readonly ElementSchema[];
  onChange: (elements: ElementSchema[]) => void;
  titre?: string;
  /** Lecture seule (exemple fourni, exercice d'un collegue) : le terrain s'affiche, sans outils. */
  lectureSeule?: boolean;
  /** Contenu affiche a droite en plein ecran (le materiel calcule). */
  lateral?: React.ReactNode;
}

interface Glissement { index: number; depart: [number, number]; origine: ElementSchema; avant: ElementSchema[]; bouge: boolean }
interface Menu { index: number; x: number; y: number }

export function EditeurSchema({ valeur, onChange, titre = "Schéma de l'exercice", lectureSeule = false, lateral }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const historique = useRef<ElementSchema[][]>([]);
  const glissement = useRef<Glissement | null>(null);
  const appuiLong = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Dernier etat connu, pour les gestionnaires d'evenements (evite de relire une valeur perimee pendant un glissement).
  const courant = useRef<readonly ElementSchema[]>(valeur);
  courant.current = valeur;

  const [outil, setOutil] = useState<Outil>("deplacer");
  const [couleur, setCouleur] = useState<CouleurJoueur>("bleu");
  const [angle, setAngle] = useState<Angle>(0);
  const [depart, setDepart] = useState<[number, number] | null>(null);
  const [curseur, setCurseur] = useState<[number, number] | null>(null);
  const [selection, setSelection] = useState<number | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [pleinEcran, setPleinEcran] = useState(false);
  const [annulable, setAnnulable] = useState(false);

  const valider = useCallback((suivant: ElementSchema[], avant: readonly ElementSchema[] = courant.current) => {
    historique.current.push([...avant]);
    if (historique.current.length > 60) historique.current.shift();
    setAnnulable(true);
    onChange(suivant);
  }, [onChange]);

  const annuler = useCallback(() => {
    const precedent = historique.current.pop();
    if (!precedent) return;
    setAnnulable(historique.current.length > 0);
    setSelection(null);
    setDepart(null);
    onChange(precedent);
  }, [onChange]);

  const choisirOutil = (o: Outil) => { setOutil(o); setDepart(null); setCurseur(null); setMenu(null); };

  const point = (e: React.PointerEvent): [number, number] => {
    const r = svg.current!.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * LARGEUR_TERRAIN), Math.round(((e.clientY - r.top) / r.height) * HAUTEUR_TERRAIN)];
  };
  const indexSous = (cible: EventTarget | null): number | null => {
    const g = (cible as Element | null)?.closest?.("[data-i]");
    return g ? Number(g.getAttribute("data-i")) : null;
  };

  const arreterAppuiLong = () => { if (appuiLong.current) { clearTimeout(appuiLong.current); appuiLong.current = null; } };

  const auClic = (e: React.PointerEvent<SVGSVGElement>) => {
    if (lectureSeule || e.button !== 0) return;
    setMenu(null);
    const p = point(e);
    const i = indexSous(e.target);
    // La gomme efface ce qu'on touche ; « Déplacer » saisit l'element. Avec un outil de pose, on pose, meme sur un element
    // (un ballon sous un joueur, l'arrivee d'une passe sur un partenaire).
    if (i !== null && outil === "gomme") { valider(retirer(courant.current, i)); setSelection(null); return; }
    if (i !== null && outil === "deplacer") {
      setSelection(i);
      glissement.current = { index: i, depart: p, origine: courant.current[i], avant: [...courant.current], bouge: false };
      try { svg.current?.setPointerCapture(e.pointerId); } catch { /* pas de capture : le glissement suit quand meme */ }
      if (e.pointerType !== "mouse") {
        const { clientX, clientY } = e;
        appuiLong.current = setTimeout(() => {
          if (glissement.current && !glissement.current.bouge) { glissement.current = null; setMenu({ index: i, x: clientX, y: clientY }); }
        }, APPUI_LONG_MS);
      }
      return;
    }
    setSelection(null);
    if (outil === "deplacer" || outil === "gomme") return;
    if (outil === "passe" || outil === "course") {
      if (!depart) { setDepart(p); return; }
      valider(ajouter(courant.current, nouvelleFleche(outil, depart, p)));
      setDepart(null); setCurseur(null);
      return;
    }
    valider(ajouter(courant.current, nouvelElement(outil, p[0], p[1], { couleur, angle })));
  };

  const auDeplacement = (e: React.PointerEvent<SVGSVGElement>) => {
    const g = glissement.current;
    const p = point(e);
    if (g) {
      const dx = p[0] - g.depart[0];
      const dy = p[1] - g.depart[1];
      if (!g.bouge && Math.abs(dx) + Math.abs(dy) < SEUIL_GLISSEMENT) return;
      if (!g.bouge) { g.bouge = true; arreterAppuiLong(); historique.current.push(g.avant); setAnnulable(true); }
      onChange(remplacer(courant.current, g.index, deplacer(g.origine, dx, dy)));
      return;
    }
    if (depart) setCurseur(p);
  };

  const finGlissement = () => { arreterAppuiLong(); glissement.current = null; };

  const auMenu = (e: React.MouseEvent<SVGSVGElement>) => {
    e.preventDefault();
    if (lectureSeule) return;
    const i = indexSous(e.target);
    if (i === null) return;
    glissement.current = null;
    setSelection(i);
    setMenu({ index: i, x: e.clientX, y: e.clientY });
  };

  // Plein ecran voulu par la personne. La demande au navigateur est asynchrone : si l'on sort (Echap) avant qu'elle aboutisse,
  // le navigateur passerait en plein ecran APRES la sortie, et la page resterait coincee sur la scene seule.
  const pleinEcranVoulu = useRef(false);
  const basculerPleinEcran = useCallback((actif: boolean) => {
    pleinEcranVoulu.current = actif;
    setPleinEcran(actif);
    document.body.style.overflow = actif ? "hidden" : "";
    // Vrai plein ecran du navigateur quand il le permet ; sinon la scene occupe tout de meme la fenetre.
    if (actif) {
      scene.current?.requestFullscreen?.()
        .then(() => { if (!pleinEcranVoulu.current && document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined); })
        .catch(() => undefined);
    } else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => undefined);
  }, []);

  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setMenu(null); setDepart(null); if (pleinEcran) basculerPleinEcran(false); }
    };
    const sortie = () => { if (!document.fullscreenElement) { pleinEcranVoulu.current = false; setPleinEcran(false); document.body.style.overflow = ""; } };
    document.addEventListener("keydown", touche);
    document.addEventListener("fullscreenchange", sortie);
    return () => { document.removeEventListener("keydown", touche); document.removeEventListener("fullscreenchange", sortie); document.body.style.overflow = ""; };
  }, [pleinEcran, basculerPleinEcran]);

  useEffect(() => {
    if (!menu) return;
    const fermer = (e: PointerEvent) => { if (!(e.target as Element).closest("[data-menu-schema]")) setMenu(null); };
    document.addEventListener("pointerdown", fermer);
    return () => document.removeEventListener("pointerdown", fermer);
  }, [menu]);

  const auClavier = (e: React.KeyboardEvent) => {
    if ((e.key === "Delete" || e.key === "Backspace") && selection !== null && !lectureSeule) {
      e.preventDefault();
      valider(retirer(courant.current, selection));
      setSelection(null);
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); annuler(); }
  };

  const elementMenu = menu ? valeur[menu.index] : undefined;
  const trace = depart && curseur && (outil === "passe" || outil === "course") ? { t: outil, x: depart[0], y: depart[1], x2: curseur[0], y2: curseur[1] } : null;
  const pleine = valeur.length >= MAX_ELEMENTS;

  const bouton = (actif: boolean, rouge = false) =>
    `inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-1 text-xs font-semibold transition ${
      actif ? (rouge ? "border-danger bg-danger/15 text-danger" : "border-accent bg-accent/15 text-accent") : "border-line2 bg-panel2 text-ink hover:border-accent/60"
    }`;

  return (
    <div
      ref={scene} data-testid="editeur-schema"
      className={pleinEcran ? "fixed inset-0 z-[60] grid grid-cols-1 gap-x-4 overflow-auto bg-panel p-4 lg:grid-cols-[minmax(0,1fr)_280px]" : "panel p-4"}
    >
      <div className="min-w-0 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-bold text-ink">{titre}</h2>
          <button type="button" className="btn !min-h-8 !px-3 !py-1 text-xs" onClick={() => basculerPleinEcran(!pleinEcran)} aria-pressed={pleinEcran}>
            {pleinEcran ? <><Minimize2 size={13} /> Quitter le plein écran</> : <><Maximize2 size={13} /> Plein écran</>}
          </button>
        </div>

        {!lectureSeule && (
          <>
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Outils de schéma">
              <button type="button" className={bouton(outil === "deplacer")} aria-pressed={outil === "deplacer"} onClick={() => choisirOutil("deplacer")}><Move size={14} /> Déplacer</button>
              {OUTILS_OBJETS.map((o) => (
                <button key={o.id} type="button" className={bouton(outil === o.id)} aria-pressed={outil === o.id} onClick={() => choisirOutil(o.id)}>
                  <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden>{o.icone}</svg>{o.nom}
                </button>
              ))}
              <span className="mx-0.5 hidden h-6 w-px bg-line sm:block" aria-hidden />
              {OUTILS_FLECHES.map((o) => (
                <button key={o.id} type="button" className={bouton(outil === o.id)} aria-pressed={outil === o.id} onClick={() => choisirOutil(o.id)}>
                  <svg viewBox="0 0 16 16" className="h-4 w-4" aria-hidden><path d="M2 12L13 4M13 4H8.5M13 4V8.5" stroke="currentColor" fill="none" strokeWidth="1.6" strokeDasharray={o.pointille ? "2.5 2" : undefined} strokeLinecap="round" /></svg>{o.nom}
                </button>
              ))}
              <span className="mx-0.5 hidden h-6 w-px bg-line sm:block" aria-hidden />
              <button type="button" className={bouton(outil === "gomme", true)} aria-pressed={outil === "gomme"} onClick={() => choisirOutil("gomme")}><Eraser size={14} /> Gomme</button>
              <button type="button" className={bouton(false)} onClick={annuler} disabled={!annulable}><Undo2 size={14} /> Annuler</button>
              <button type="button" className={bouton(false)} disabled={valeur.length === 0} onClick={() => { valider([]); setSelection(null); setDepart(null); }}>Tout effacer</button>
            </div>

            {(outil === "joueur" || estOriente(outil as TypeElement)) && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-panel2 px-3 py-2 text-xs text-muted">
                {outil === "joueur" ? (
                  <div className="flex items-center gap-2" role="group" aria-label="Couleur du joueur">
                    <span>Couleur du joueur</span>
                    {COULEURS_JOUEUR.map((c) => (
                      <button
                        key={c.id} type="button" title={c.nom} aria-label={`Couleur ${c.nom.toLowerCase()}`} aria-pressed={couleur === c.id} onClick={() => setCouleur(c.id)}
                        className={`h-6 w-6 rounded-full ring-1 ring-line2 ${couleur === c.id ? "outline outline-2 outline-offset-2 outline-accent" : ""}`} style={{ background: c.hex }}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center gap-2" role="group" aria-label="Orientation">
                    <span>Orientation</span>
                    {ANGLES.map((a) => (
                      <button
                        key={a.angle} type="button" title={a.nom} aria-label={a.nom} aria-pressed={angle === a.angle} onClick={() => setAngle(a.angle)}
                        className={`grid h-8 w-9 place-items-center rounded-lg border ${angle === a.angle ? "border-accent bg-accent/15 text-accent" : "border-line2 bg-panel text-ink"}`}
                      ><TraitAngle angle={a.angle} /></button>
                    ))}
                  </div>
                )}
                <span>{outil === "joueur" ? "Pour changer un joueur déjà placé : clic droit dessus." : "Modifiable ensuite par clic droit sur l'objet posé."}</span>
              </div>
            )}
          </>
        )}

        <div className="grid justify-items-center overflow-hidden rounded-xl bg-panel2" onKeyDown={auClavier} tabIndex={0} aria-label="Terrain : Suppr efface l'élément sélectionné, Ctrl+Z annule">
          <SchemaTerrain
            ref={svg} elements={valeur} editable={!lectureSeule} selection={selection} trace={trace}
            label="Terrain de l'exercice : cliquer pour placer, glisser pour déplacer, clic droit pour modifier"
            gestes={{ onPointerDown: auClic, onPointerMove: auDeplacement, onPointerUp: finGlissement, onPointerCancel: finGlissement, onContextMenu: auMenu }}
            className={`block h-auto ${pleinEcran ? "w-[min(100%,calc((100vh-190px)*400/260))]" : "w-[min(100%,calc(64vh*400/260))]"} ${outil === "gomme" ? "cursor-not-allowed" : "cursor-crosshair"}`}
          />
        </div>
        <p className="min-h-[18px] text-xs text-faint" aria-live="polite">{lectureSeule ? "Exemple en lecture seule : duplique-le pour le modifier." : pleine ? `Schéma plein (${MAX_ELEMENTS} éléments).` : AIDES[outil]}</p>
      </div>

      {pleinEcran && lateral && <aside className="mt-3 min-w-0 border-line lg:mt-0 lg:border-l lg:pl-4">{lateral}</aside>}

      {menu && elementMenu && (
        <div
          role="menu" data-menu-schema aria-label="Modifier l'élément"
          className="fixed z-[80] grid min-w-44 gap-2 rounded-xl border border-line2 bg-panel p-2 shadow-pop"
          style={{ left: Math.max(8, Math.min(menu.x, (typeof window === "undefined" ? 0 : window.innerWidth) - 190)), top: Math.max(8, Math.min(menu.y, (typeof window === "undefined" ? 0 : window.innerHeight) - 150)) }}
        >
          {elementMenu.t === "joueur" && (
            <div className="grid gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-faint">Couleur</span>
              <div className="flex flex-wrap gap-1.5">
                {COULEURS_JOUEUR.map((c) => (
                  <button key={c.id} type="button" role="menuitemradio" title={c.nom} aria-label={`Couleur ${c.nom.toLowerCase()}`} aria-checked={elementMenu.couleur === c.id}
                    className={`h-6 w-6 rounded-full ring-1 ring-line2 ${elementMenu.couleur === c.id ? "outline outline-2 outline-offset-2 outline-accent" : ""}`} style={{ background: c.hex }}
                    onClick={() => { valider(recolorer(courant.current, menu.index, c.id)); setMenu(null); }} />
                ))}
              </div>
            </div>
          )}
          {(elementMenu.t === "but" || elementMenu.t === "minibut" || elementMenu.t === "echelle") && (
            <div className="grid gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-faint">Orientation</span>
              <div className="flex gap-1.5">
                {ANGLES.map((a) => (
                  <button key={a.angle} type="button" role="menuitemradio" title={a.nom} aria-label={a.nom} aria-checked={elementMenu.angle === a.angle}
                    className={`grid h-8 w-9 place-items-center rounded-lg border ${elementMenu.angle === a.angle ? "border-accent bg-accent/15 text-accent" : "border-line2 bg-panel2 text-ink"}`}
                    onClick={() => { valider(orienter(courant.current, menu.index, a.angle)); setMenu(null); }}><TraitAngle angle={a.angle} /></button>
                ))}
              </div>
            </div>
          )}
          <button type="button" role="menuitem" className="rounded-lg bg-danger/15 px-3 py-1.5 text-left text-sm font-semibold text-danger"
            onClick={() => { valider(retirer(courant.current, menu.index)); setSelection(null); setMenu(null); }}>Supprimer</button>
        </div>
      )}
    </div>
  );
}
