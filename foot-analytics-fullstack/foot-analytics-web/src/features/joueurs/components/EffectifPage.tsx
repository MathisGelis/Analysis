// src/features/joueurs/components/EffectifPage.tsx
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Pencil, Plus, Save, Search, Trash2, Users, X } from "lucide-react";

import { api } from "@/shared/lib/api";
import { Maillot } from "@/features/clubs/components/Maillot";
import { useOwnClubId } from "@/features/equipes/lib/own-club-context";
import { useOwnEquipe } from "@/features/equipes/lib/own-equipe-context";
import { Modal } from "@/shared/ui/Modal";
import { EtatVide } from "@/shared/ui/EtatVide";
import { Segments } from "@/shared/ui/Segments";
import { Select } from "@/shared/ui/Select";
import { optionsSimples } from "@/shared/lib/selecteur";
import type { Joueur } from "@/shared/lib/types";
import { debug } from "@/shared/lib/debug";
import { STATUTS_MUTATION } from "@/features/tactique/lib/mutations";
import { useFeedback } from "@/shared/lib/feedback-context";
import { COLONNES_VUE, lireVue, VUE_PAR_DEFAUT, VUES_EFFECTIF, type BlessureEffectif, type VueEffectif } from "@/features/joueurs/lib/vues-effectif";
import { COLONNES_TRI, sensParDefaut, trierEffectif, type CleTri, type Sens } from "@/features/joueurs/lib/tri-effectif";

import { JoueurAddModal } from "./JoueurAddModal";
import { COLONNES } from "./colonnes-effectif";
import { AvertissementSante } from "@/shared/ui/AvertissementSante";

const POSTES = ["TOUS","GB","DD","DC","DG","MD","MC","MO","AT","AG","AD","MIL"];
const OPTIONS_POSTES_FILTRE = optionsSimples(POSTES);
/** « Automatique » : le poste le plus joue d'apres les feuilles de match. */
const OPTIONS_POSTES = [{ valeur: "", libelle: "Automatique" }, ...optionsSimples(POSTES.filter((p) => p !== "TOUS"))];
const OPTIONS_TRI = COLONNES_TRI.map((c) => ({ valeur: c.cle, libelle: `Tri · ${c.libelle}` }));

export default function EffectifPage() {
  const { notifier, confirmer } = useFeedback();
  const CLUB_PROPRE_ID = useOwnClubId();
  const { equipeId } = useOwnEquipe();   // <- equipe selectionnee globalement
  const router = useRouter();
  const [joueurs, setJoueurs] = useState<Joueur[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [posteFilter, setPosteFilter] = useState("TOUS");
  const [vue, setVue] = useState<VueEffectif>(VUE_PAR_DEFAUT);
  useEffect(() => { try { setVue(lireVue(localStorage.getItem("fa.vue.effectif"))); } catch { /* stockage indisponible */ } }, []);
  const changerVue = (choisie: VueEffectif) => {
    setVue(choisie);
    try { localStorage.setItem("fa.vue.effectif", choisie); } catch { /* facultatif */ }
  };
  const ids = COLONNES_VUE[vue];
  // Les blessures ne sont lues que pour la vue qui les montre : chaque lecture medicale est tracee cote API.
  const [blessures, setBlessures] = useState<BlessureEffectif[] | null>(null);
  const avecEtat = ids.includes("etat");
  useEffect(() => {
    if (!avecEtat || blessures) return;
    let annule = false;
    api.blessures().then((b) => { if (!annule) setBlessures(b); }).catch(() => { /* la colonne garde ses tirets */ });
    return () => { annule = true; };
  }, [avecEtat, blessures]);
  const [tri, setTri] = useState<{ cle: CleTri; sens: Sens }>({ cle: "matchs", sens: "desc" });
  const [edit, setEdit] = useState<Joueur | null>(null);
  const [creating, setCreating] = useState(false);
  // Nom de l'equipe selectionnee (pour l'afficher dans le header de la
  // modale d'ajout). On le derive en chargeant la liste des equipes.
  const [equipeNom, setEquipeNom] = useState<string>("");

  // Charge l'effectif filtre sur l'equipe propre selectionnee. Si aucune
  // n'est selectionnee (pas de cookie encore), on retombe sur l'effectif
  // global du club.
  const reload = useCallback(async () => {
    setLoading(true);
    if (equipeId) {
      debug("[effectif] reload equipe", equipeId);
      try {
        const data = await api.effectifEquipe(equipeId);
        debug("[effectif] effectif recu", data.length, "joueurs");
        try {
          const equipes = await api.equipes();
          const eq = equipes.find((e: any) => e.id === equipeId);
          setEquipeNom(eq?.nom ?? "");
        } catch { /* facultatif, pas critique */ }
        setJoueurs(data);
      } catch (err) {
        console.error("[effectif] erreur reload", err);
        setJoueurs([]);
      }
    } else {
      // Pas d'equipe -> etat vide (pas de fallback global au club qui
      // melangerait toutes les saisons)
      setJoueurs([]);
      setEquipeNom("");
    }
    setLoading(false);
  }, [equipeId]);
  useEffect(() => { reload(); }, [reload, CLUB_PROPRE_ID]);

  const data = useMemo(() => {
    let r = [...joueurs];
    if (q) {
      const t = q.toLowerCase();
      r = r.filter((j) =>
        j.nom.toLowerCase().includes(t) || (j.prenom ?? "").toLowerCase().includes(t));
    }
    if (posteFilter !== "TOUS") r = r.filter((j) => j.poste === posteFilter);
    r = trierEffectif(r, tri.cle, tri.sens);
    return r;
  }, [joueurs, q, posteFilter, tri]);

  // Clic sur un en-tete : meme colonne = on inverse le sens ; autre colonne = son sens naturel.
  const trierPar = useCallback((cle: CleTri) => {
    setTri((t) => (t.cle === cle ? { cle, sens: t.sens === "asc" ? "desc" : "asc" } : { cle, sens: sensParDefaut(cle) }));
  }, []);

  async function handleDelete(j: Joueur) {
    if (!(await confirmer({
      titre: `Supprimer ${j.prenom} ${j.nom} ?`,
      message: "Le joueur est supprimé de la base, toutes saisons confondues (ses stats de match restent dans les feuilles).",
      danger: true,
    }))) return;
    try {
      await api.deleteJoueur(j.id);
      await reload();
      notifier.succes(`${j.prenom} ${j.nom} supprimé.`);
    } catch (e) {
      notifier.erreur("Suppression impossible : le backend est-il démarre ? " + (e as Error).message);
    }
  }

  // Maj rapide des buts / passes : mise a jour optimiste puis PUT ; la saisie
  // est enregistree pour l'equipe (donc la saison) affichee, jamais sur le
  // compteur global du joueur. En cas d'echec on remet l'ancienne valeur.
  async function patchStat(id: string, patch: { buts?: number; passesDecisives?: number }) {
    const prev = joueurs.find((x) => x.id === id);
    if (!prev || !equipeId) return;
    setJoueurs((arr) =>
      arr.map((x) => (x.id === id ? { ...x, ...patch } : x)),
    );
    try {
      await api.definirStatEquipe(id, equipeId, patch);
    } catch (e) {
      setJoueurs((arr) => arr.map((x) => (x.id === id ? prev : x)));
      notifier.erreur("Sauvegarde impossible : " + (e as Error).message);
    }
  }

  return (
    <div className="space-y-6 fade-up">
      <header className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-ink">Effectif</h1>
            <div className="h-section mt-1">
              {equipeNom ? `${data.length} joueur${data.length > 1 ? "s" : ""}, ${equipeNom}` : "Aucune équipe sélectionnée"}
            </div>
          </div>
          <button className="btn btn-primary" onClick={()=>setCreating(true)}>
            <Plus size={14}/> Ajouter
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segments options={VUES_EFFECTIF} valeur={vue} onChange={changerVue} label="Vue de l'effectif" className="mr-auto" />
          <div className="flex items-center gap-2 rounded-lg border border-line bg-panel px-3 py-1.5">
            <Search size={13} className="text-faint" aria-hidden />
            <input
              value={q} onChange={(e)=>setQ(e.target.value)}
              placeholder="Filtrer par nom" aria-label="Filtrer par nom"
              className="w-36 bg-transparent text-sm outline-none placeholder:text-faint"
            />
          </div>
          <Select valeur={posteFilter} onChange={setPosteFilter} className="btn" ariaLabel="Filtrer par poste" options={OPTIONS_POSTES_FILTRE} recherche={false}/>
          <div className="flex items-center gap-1">
            <Select valeur={tri.cle} onChange={(v)=>{ const cle = v as CleTri; setTri({ cle, sens: sensParDefaut(cle) }); }}
              className="btn" ariaLabel="Trier l'effectif par" options={OPTIONS_TRI} recherche={false} largeurListe={200}/>
            <button type="button" className="btn !p-2.5" onClick={() => setTri((t) => ({ ...t, sens: t.sens === "asc" ? "desc" : "asc" }))}
              aria-label={tri.sens === "asc" ? "Ordre croissant, inverser" : "Ordre décroissant, inverser"}
              title={tri.sens === "asc" ? "Croissant" : "Décroissant"}>
              {tri.sens === "asc" ? <ArrowUp size={14}/> : <ArrowDown size={14}/>}
            </button>
          </div>
        </div>
      </header>

      <section className="panel p-5">
        {loading ? (
          <div className="text-sm text-muted py-8 text-center">Chargement de l'effectif…</div>
        ) : data.length === 0 ? (
          joueurs.length === 0 ? (
            <EtatVide
              data-testid="effectif-vide" icone={Users}
              titre={equipeId ? "Aucun joueur dans l'effectif" : "Aucune équipe sélectionnée"}
              message={equipeId
                ? "Ajoutez les joueurs de l'équipe, ou importez des feuilles de match : les joueurs qui y figurent rejoignent l'effectif automatiquement."
                : "Choisissez une équipe avec le sélecteur en bas de la barre latérale pour voir son effectif."}
              action={equipeId ? { libelle: "Ajouter un joueur", onClick: () => setCreating(true), icone: Plus } : undefined}
            />
          ) : (
            <EtatVide
              data-testid="effectif-filtre-vide" icone={Search} titre="Aucun joueur ne correspond"
              message="Aucun joueur ne correspond à ce filtre ou à ce poste."
              secondaire={{ libelle: "Effacer les filtres", onClick: () => { setQ(""); setPosteFilter("TOUS"); } }}
            />
          )
        ) : (
        <table className="table-fm table-dense table-compact">
          <thead>
            <tr>
              <ThTri cle="numero" tri={tri} onTri={trierPar} titre="Numéro le plus porté cette saison">N°</ThTri>
              <ThTri cle="nom" tri={tri} onTri={trierPar}>Joueur</ThTri>
              {ids.map((id) => {
                const c = COLONNES[id];
                const masque = vue === "general" ? c.masque ?? "" : "";
                return c.cle
                  ? <ThTri key={id} cle={c.cle} tri={tri} onTri={trierPar} className={`${c.align ?? ""} ${masque}`} titre={c.titre}>{c.label}</ThTri>
                  : <th key={id} className={`${c.align ?? ""} ${masque}`} title={c.titre}>{c.label}</th>;
              })}
              <th className="col-fixe text-right"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {data.map((j)=>(
              <tr key={j.id}>
                <td className="w-12 sm:w-16">
                  <Maillot clubId={j.clubId} numero={j.numeroFavori ?? null} gardien={j.poste === "GB"} />
                </td>
                <td>
                  <Link href={`/joueur/${j.id}`} className="font-semibold leading-snug text-ink transition-colors hover:text-accent">
                    {j.prenom} {j.nom}
                  </Link>
                </td>
                {ids.map((id) => {
                  const c = COLONNES[id];
                  const masque = vue === "general" ? c.masque ?? "" : "";
                  return <td key={id} className={`${c.align ?? ""} ${c.classe ?? ""} ${masque}`}>{c.cell(j, { patchStat, blessures })}</td>;
                })}
                <td className="col-fixe">
                  <div className="flex items-center gap-1 justify-end">
                    <button className="btn !border-transparent !bg-transparent !p-1.5 text-muted hover:!bg-line/60 hover:text-ink sm:!p-2" onClick={()=>setEdit(j)}
                      aria-label={`Modifier ${j.prenom} ${j.nom}`} title="Modifier">
                      <Pencil size={13}/>
                    </button>
                    <button className="btn !border-transparent !bg-transparent !p-1.5 text-muted hover:!bg-line/60 hover:!text-danger sm:!p-2" onClick={()=>handleDelete(j)}
                      aria-label={`Supprimer ${j.prenom} ${j.nom}`} title="Supprimer">
                      <Trash2 size={13}/>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        )}
        {!loading && data.length > 0 && (
          <p className="mt-3 text-[11px] leading-relaxed text-faint" data-testid="legende-colonnes">
            {ids.filter((id) => COLONNES[id].titre).map((id, k) => (
              <span key={id}>
                {k > 0 && " · "}
                <span className="font-semibold text-muted">{COLONNES[id].label}</span> {COLONNES[id].titre!.charAt(0).toLowerCase() + COLONNES[id].titre!.slice(1)}
              </span>
            ))}
          </p>
        )}
      </section>

      {edit && (
        <JoueurForm
          joueur={edit}
          clubId={CLUB_PROPRE_ID}
          onClose={() => setEdit(null)}
          onSaved={async () => { setEdit(null); await reload(); }}
        />
      )}

      {creating && equipeId && (
        <JoueurAddModal
          equipeId={equipeId}
          equipeNom={equipeNom}
          onClose={() => setCreating(false)}
          onSaved={async () => {
            debug("[effectif] onSaved -> reload effectif", equipeId);
            setCreating(false);
            await reload();
            // Force aussi un refresh Server Components (dashboard, etc.).
            router.refresh();
          }}
        />
      )}

      {creating && !equipeId && (
        <Modal open={true} onClose={() => setCreating(false)} maxWidth="max-w-md">
          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-ink">
              Sélectionne une équipe
            </h2>
            <p className="text-sm text-muted">
              Pour ajouter un joueur à l'effectif, il faut d'abord choisir
              une équipe via le sélecteur en bas de la barre latérale.
            </p>
            <div className="flex justify-end">
              <button className="btn" onClick={() => setCreating(false)}>OK</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ---- En-tete de colonne triable : un bouton dans le <th>, l'etat est annonce par aria-sort. ---- */
function ThTri({
  cle, tri, onTri, children, className = "", titre,
}: {
  cle: CleTri; tri: { cle: CleTri; sens: Sens }; onTri: (c: CleTri) => void;
  children: React.ReactNode; className?: string; titre?: string;
}) {
  const actif = tri.cle === cle;
  const libelle = COLONNES_TRI.find((c) => c.cle === cle)?.libelle ?? "";
  return (
    <th className={className} aria-sort={actif ? (tri.sens === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => onTri(cle)}
        className={`group inline-flex items-center gap-1 whitespace-nowrap sm:uppercase tracking-[inherit] transition-colors hover:text-ink ${actif ? "text-ink" : ""}`}
        title={titre ? `${titre} (cliquer pour trier)` : `Trier par ${libelle.toLowerCase()}`}>
        {children}
        {actif
          ? (tri.sens === "asc" ? <ArrowUp size={11} aria-hidden /> : <ArrowDown size={11} aria-hidden />)
          : <ArrowDown size={11} aria-hidden className="opacity-0 transition-opacity group-hover:opacity-40 group-focus-visible:opacity-40" />}
      </button>
    </th>
  );
}

/* ---- Drawer d'edition / creation ---- */
function JoueurForm({
  joueur, clubId, onClose, onSaved,
}: { joueur: Joueur | null; clubId: string; onClose: () => void; onSaved: () => void }) {
  const isNew = !joueur;
  const [form, setForm] = useState({
    nom: joueur?.nom ?? "",
    prenom: joueur?.prenom ?? "",
    poste: joueur?.poste ?? "",
    numeroFavori: joueur?.numeroFavori ?? undefined,
    statutMutation: joueur?.statutMutation ?? "Non connu",
    commentaire: joueur?.commentaire ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof typeof form>(k: K, v: (typeof form)[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function save() {
    setSaving(true); setError(null);
    try {
      if (isNew) {
        await api.createJoueur({ ...form, poste: form.poste || undefined, clubId });
      } else {
        // Commentaire inchange : non renvoye (un ancien texte plus long que la limite actuelle ne bloque pas la modification).
        const { commentaire, ...reste } = form;
        await api.updateJoueur(joueur!.id, { ...(commentaire === (joueur!.commentaire ?? "") ? reste : form), poste: form.poste || null });
      }
      onSaved();
    } catch (e) {
      setError("Échec : vérifiez que le backend est démarré. " + (e as Error).message);
      setSaving(false);
    }
  }

  return (
    <Modal open={true} onClose={onClose} maxWidth="max-w-lg">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display text-xl font-bold text-ink">
          {isNew ? "Ajouter un joueur" : `Modifier ${joueur!.prenom} ${joueur!.nom}`}
        </h2>
        <button className="btn text-xs" onClick={onClose}><X size={14}/></button>
      </div>

      <div className="grid grid-cols-2 gap-3">
          <Field label="Prénom"><input className="inp" value={form.prenom}
            onChange={(e)=>set("prenom", e.target.value)}/></Field>
          <Field label="Nom"><input className="inp" value={form.nom}
            onChange={(e)=>set("nom", e.target.value)}/></Field>
          <Field label="Poste">
            <Select valeur={form.poste} onChange={(v)=>set("poste", v)} ariaLabel="Poste" options={OPTIONS_POSTES}/>
          </Field>
          <Field label="Numéro"><input type="number" className="inp"
            value={form.numeroFavori ?? ""} onChange={(e)=>set("numeroFavori", e.target.value? +e.target.value: undefined)}/></Field>
          <Field label="Statut">
            <Select valeur={form.statutMutation} onChange={(v)=>set("statutMutation", v)} ariaLabel="Statut" options={optionsSimples(STATUTS_MUTATION)}/>
          </Field>
          <div className="col-span-2">
            <Field label="Commentaire staff"><input className="inp" value={form.commentaire} maxLength={200}
              onChange={(e)=>set("commentaire", e.target.value)}/>
              <AvertissementSante texte={form.commentaire} className="mt-1" /></Field>
          </div>
        </div>

        {error && <p className="text-danger text-xs mt-3">{error}</p>}

        <div className="flex justify-end gap-2 mt-5">
          <button className="btn" onClick={onClose}>Annuler</button>
          <button className="btn btn-primary" onClick={save} disabled={saving}>
            <Save size={14}/> {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="stat-label">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}
