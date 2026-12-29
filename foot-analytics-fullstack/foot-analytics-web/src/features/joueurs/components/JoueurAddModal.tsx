"use client";
// src/features/joueurs/components/JoueurAddModal.tsx
//
// Modale d'ajout d'un joueur a un effectif. Deux modes :
//   - "Existant" : recherche dans toute la base, autocomplete. Permet
//     de re-attacher un joueur d'une saison precedente sans le ressaisir
//     (utile au debut d'une nouvelle saison ou il rejoint l'equipe).
//   - "Nouveau" : formulaire libre. Tous les champs sont OPTIONNELS
//     sauf le nom. Pas de stats de match (matchs, buts, etc.) — elles
//     se construiront automatiquement avec les FMI futures.

import { useEffect, useState } from "react";
import {
  Plus, Save, Search, User, UserPlus, X,
} from "lucide-react";

import { api } from "@/shared/lib/api";
import { Modal } from "@/shared/ui/Modal";
import { DatePicker } from "@/shared/ui/DatePicker";
import { Select } from "@/shared/ui/Select";
import { optionsSimples } from "@/shared/lib/selecteur";
import { useClub } from "@/features/clubs/lib/clubs-context";
import { saisonPassee, type DerniereSaison } from "@/features/joueurs/lib/parcours-joueur";

const POSTES = ["G", "DC", "DD", "DG", "MD", "MC", "MO", "AD", "AG", "BU"];
const PIEDS = ["", "Droit", "Gauche", "Mixte"];
const STATUTS_MUTATION = ["Non connu", "Pas mutation", "Mutation", "Mutation hors delai"];
const OPTIONS_POSTES = [{ valeur: "", libelle: "Automatique" }, ...optionsSimples(POSTES)];
const OPTIONS_PIEDS = PIEDS.map((p) => ({ valeur: p, libelle: p || "—" }));
const OPTIONS_STATUTS = optionsSimples(STATUTS_MUTATION);

interface JoueurExistant {
  id: string;
  nom: string;
  prenom?: string | null;
  licence?: string | null;
  poste?: string | null;
  clubId?: string | null;
  equipesAttachees?: string[] | null;
  derniereSaison?: DerniereSaison | null;
}

export function JoueurAddModal({
  equipeId, equipeNom, onClose, onSaved,
}: {
  equipeId: string;
  equipeNom?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [mode, setMode] = useState<"existant" | "nouveau">("existant");

  return (
    <Modal open={true} onClose={onClose} maxWidth="max-w-2xl">
      <div className="flex items-center gap-3 pb-4 mb-5 border-b border-line">
        <div className="w-10 h-10 rounded-lg bg-accent/15 grid place-items-center shrink-0">
          <UserPlus size={18} className="text-accent"/>
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="font-display text-lg font-bold text-ink leading-tight">
            Ajouter un joueur à l'effectif
          </h2>
          {equipeNom && (
            <p className="text-xs text-muted mt-0.5">Équipe : {equipeNom}</p>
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

      {/* Toggle mode */}
      <div className="flex gap-1.5 mb-5">
        <button
          onClick={() => setMode("existant")}
          className={`flex-1 px-3 py-2 rounded-md text-xs font-semibold border transition flex items-center justify-center gap-1.5 ${
            mode === "existant"
              ? "bg-accent/15 border-accent/40 text-accent"
              : "border-line text-muted hover:bg-line/30"
          }`}
        >
          <Search size={12}/> Joueur existant
        </button>
        <button
          onClick={() => setMode("nouveau")}
          className={`flex-1 px-3 py-2 rounded-md text-xs font-semibold border transition flex items-center justify-center gap-1.5 ${
            mode === "nouveau"
              ? "bg-accent/15 border-accent/40 text-accent"
              : "border-line text-muted hover:bg-line/30"
          }`}
        >
          <UserPlus size={12}/> Nouveau joueur
        </button>
      </div>

      {mode === "existant" ? (
        <ExistantPanel equipeId={equipeId} onClose={onClose} onSaved={onSaved}/>
      ) : (
        <NouveauPanel equipeId={equipeId} onClose={onClose} onSaved={onSaved}/>
      )}
    </Modal>
  );
}

/* ---- Mode "Joueur existant" : recherche + attach ---- */

function ExistantPanel({
  equipeId, onClose, onSaved,
}: {
  equipeId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<JoueurExistant[]>([]);
  const [loading, setLoading] = useState(false);
  const [attaching, setAttaching] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Debounce recherche
  useEffect(() => {
    setError(null);
    if (q.trim().length < 2) { setResults([]); return; }
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const r = await api.searchJoueurs(q.trim());
        setResults(r);
      } catch (e: any) {
        setError(e?.message ?? "Erreur de recherche");
      } finally { setLoading(false); }
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  async function attach(j: JoueurExistant) {
    setAttaching(j.id); setError(null);
    try {
      await api.attachJoueur(equipeId, j.id);
      onSaved();
    } catch (e: any) {
      setError(e?.message ?? "Échec de l'attachement");
      setAttaching(null);
    }
  }

  return (
    <div className="space-y-4">
      <label className="block">
        <span className="text-[10px] uppercase tracking-[0.18em] text-faint font-semibold">Rechercher</span>
        <input
          autoFocus
          className="inp mt-1"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tape le nom (2 caractères minimum)..."
        />
        <p className="text-[10px] text-faint mt-1">
          La recherche cherche dans toute la base : joueurs de saisons
          précédentes, autres clubs si import croise...
        </p>
      </label>

      {error && (
        <div className="text-xs text-danger bg-danger/10 border border-danger/30 rounded-md px-3 py-2">
          {error}
        </div>
      )}

      <div className="max-h-[340px] overflow-y-auto panel-inset p-2">
        {q.trim().length < 2 ? (
          <p className="text-xs text-faint text-center py-6">
            Saisis au moins 2 caractères pour rechercher.
          </p>
        ) : loading ? (
          <p className="text-xs text-faint text-center py-6">Recherche...</p>
        ) : results.length === 0 ? (
          <p className="text-xs text-faint text-center py-6">
            Aucun joueur trouve. Essaie "Nouveau joueur" ci-dessus pour le créer.
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {results.map((j) => {
              const dejaDansCette = (j.equipesAttachees ?? []).includes(equipeId);
              return (
                <li key={j.id} className="flex items-center gap-3 py-2 px-1">
                  <div className="w-8 h-8 rounded-full bg-line/40 grid place-items-center text-faint">
                    <User size={14}/>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 font-semibold text-ink">
                      <span className="truncate">{j.prenom} {j.nom}</span>
                      {saisonPassee(j.derniereSaison) && (
                        <span className="badge shrink-0 text-[10px]" title={`Dernière saison connue : ${j.derniereSaison?.nom}`}>
                          {saisonPassee(j.derniereSaison)}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-faint">
                      <ClubDuJoueur clubId={j.clubId} />
                      {/* La licence d'un joueur d'un autre club n'est pas communiquee (matrice de visibilite). */}
                      {[j.licence ? `Licence ${j.licence}` : null, j.poste].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  {dejaDansCette ? (
                    <span className="badge text-[10px]">Déjà dans l'effectif</span>
                  ) : (
                    <button
                      onClick={() => attach(j)}
                      disabled={attaching === j.id}
                      className="btn btn-accent text-[10px]"
                    >
                      <Plus size={10}/> {attaching === j.id ? "..." : "Ajouter"}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex justify-end gap-2 pt-4 mt-5 border-t border-line">
        <button className="btn" onClick={onClose}>Fermer</button>
      </div>
    </div>
  );
}

/* ---- Mode "Nouveau joueur" : formulaire libre ---- */

function NouveauPanel({
  equipeId, onClose, onSaved,
}: {
  equipeId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    prenom: "",
    nom: "",
    licence: "",
    dateNaissance: "",
    poste: "",
    numeroFavori: "",
    piedFort: "",
    tailleCm: "",
    poidsKg: "",
    statutMutation: "Non connu",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof typeof form>(k: K, v: (typeof form)[K]) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function save() {
    setError(null);
    if (!form.nom.trim()) { setError("Le nom est requis."); return; }
    setSaving(true);
    try {
      await api.createJoueurDansEquipe(equipeId, {
        nom: form.nom.trim(),
        prenom: form.prenom.trim() || null,
        licence: form.licence.trim() || null,
        dateNaissance: form.dateNaissance || null,
        poste: form.poste || null,
        numeroFavori: form.numeroFavori ? parseInt(form.numeroFavori, 10) : null,
        piedFort: form.piedFort || null,
        tailleCm: form.tailleCm ? parseInt(form.tailleCm, 10) : null,
        poidsKg: form.poidsKg ? parseInt(form.poidsKg, 10) : null,
        statutMutation: form.statutMutation,
      });
      onSaved();
    } catch (e: any) {
      setError(e?.message ?? "Erreur lors de la création");
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Prénom">
          <input className="inp" value={form.prenom} maxLength={100}
            onChange={(e) => set("prenom", e.target.value)}/>
        </Field>
        <Field label="Nom *">
          <input className="inp" value={form.nom} autoFocus maxLength={100}
            onChange={(e) => set("nom", e.target.value)}/>
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Licence FFF">
          <input className="inp" value={form.licence} maxLength={30}
            onChange={(e) => set("licence", e.target.value)}
            placeholder="2570521234567"/>
        </Field>
        <Field label="Date de naissance">
          <DatePicker naissance valeur={form.dateNaissance} onChange={(v) => set("dateNaissance", v)} ariaLabel="Date de naissance"/>
        </Field>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Field label="Poste">
          <Select valeur={form.poste} onChange={(v) => set("poste", v)} ariaLabel="Poste" options={OPTIONS_POSTES}/>
        </Field>
        <Field label="Numéro">
          <input type="number" min={1} max={99} className="inp"
            value={form.numeroFavori}
            onChange={(e) => set("numeroFavori", e.target.value)}/>
        </Field>
        <Field label="Pied">
          <Select valeur={form.piedFort} onChange={(v) => set("piedFort", v)} ariaLabel="Pied" options={OPTIONS_PIEDS}/>
        </Field>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Field label="Taille (cm)">
          <input type="number" min={140} max={220} className="inp"
            value={form.tailleCm}
            onChange={(e) => set("tailleCm", e.target.value)}/>
        </Field>
        <Field label="Poids (kg)">
          <input type="number" min={40} max={150} className="inp"
            value={form.poidsKg}
            onChange={(e) => set("poidsKg", e.target.value)}/>
        </Field>
        <Field label="Statut mutation">
          <Select valeur={form.statutMutation} onChange={(v) => set("statutMutation", v)} ariaLabel="Statut mutation" options={OPTIONS_STATUTS}/>
        </Field>
      </div>

      {error && (
        <div className="text-xs text-danger bg-danger/10 border border-danger/30 rounded-md px-3 py-2">
          {error}
        </div>
      )}

      <p className="text-[10px] text-faint">
        Les stats de match (matchs, buts, cartons) ne sont pas demandées :
        elles seront calculées automatiquement quand des FMI seront importées.
      </p>

      <div className="flex justify-end gap-2 pt-4 mt-5 border-t border-line">
        <button className="btn" onClick={onClose}>Annuler</button>
        <button className="btn btn-accent" onClick={save} disabled={saving}>
          <Save size={14}/> {saving ? "Création..." : "Créer et ajouter"}
        </button>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-[10px] uppercase tracking-[0.18em] text-faint font-semibold">
        {label}
      </span>
      <div className="mt-1">{children}</div>
    </label>
  );
}

/** Club le plus recent du joueur, devant sa licence et son poste ("Mions · Licence 25..."). */
function ClubDuJoueur({ clubId }: { clubId?: string | null }) {
  const club = useClub(clubId);
  return club ? <><span className="font-semibold text-muted">{club.nom}</span> · </> : null;
}
