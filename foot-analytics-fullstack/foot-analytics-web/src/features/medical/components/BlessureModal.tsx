"use client";
// src/features/medical/components/BlessureModal.tsx
//
// Formulaire d'ajout/edition d'une blessure. Champs :
// - Joueur (preselect ou liste)
// - Date debut
// - Date retour (optionnel — vide tant que blessure en cours)
// - Region (select des parties du corps, alignees sur CorpsHumain) et gravite (liste)
// Aucun texte libre ni diagnostic : l'application suit la disponibilite d'un joueur, elle ne tient pas un dossier medical.
//
// Le statut est derive automatiquement : si date de retour < aujourd'hui
// -> "Retabli", sinon "Indisponible".

import { aujourdhuiIso } from "@/shared/lib/selecteur-date";
import { useState, useEffect, useMemo } from "react";
import { Save, X } from "lucide-react";

import { Modal } from "@/shared/ui/Modal";
import { DatePicker } from "@/shared/ui/DatePicker";
import { Select, type OptionSelect } from "@/shared/ui/Select";
import { optionsSimples } from "@/shared/lib/selecteur";
import { api, ApiError, messageApi } from "@/shared/lib/api";

// Regions du corps groupees pour le select. Aligne sur les zones
// reconnues par le composant CorpsHumain.
const REGIONS = [
  { group: "Tete & tronc", items: [
    "Tete", "Cou", "Epaule gauche", "Epaule droite",
    "Torse", "Dos", "Cotes", "Abdomen",
  ]},
  { group: "Membre superieur", items: [
    "Bras gauche", "Bras droit", "Coude gauche", "Coude droit",
    "Poignet gauche", "Poignet droit", "Main gauche", "Main droite",
  ]},
  { group: "Hanches", items: [
    "Hanche gauche", "Hanche droite", "Bassin", "Aine",
  ]},
  { group: "Cuisse", items: [
    "Cuisse gauche", "Cuisse droite",
    "Ischio-jambier gauche", "Ischio-jambier droit",
    "Quadriceps gauche", "Quadriceps droit",
    "Adducteurs",
  ]},
  { group: "Genou", items: [
    "Genou gauche", "Genou droit",
  ]},
  { group: "Jambe", items: [
    "Mollet gauche", "Mollet droit",
    "Tibia gauche", "Tibia droit",
  ]},
  { group: "Cheville & pied", items: [
    "Cheville gauche", "Cheville droite",
    "Pied gauche", "Pied droit",
    "Talon gauche", "Talon droit",
  ]},
];

const STATUTS = ["Indisponible", "Reprise", "Retabli"];
const OPTIONS_GRAVITES: OptionSelect[] = [
  { valeur: "", libelle: "— Non précisée —" },
  { valeur: "Legere", libelle: "Légère" },
  { valeur: "Moyenne", libelle: "Moyenne" },
  { valeur: "Grave", libelle: "Grave" },
];
const OPTIONS_STATUTS = optionsSimples(STATUTS);
const OPTIONS_REGIONS: OptionSelect[] = [
  { valeur: "", libelle: "— Sélectionne —" },
  ...REGIONS.flatMap((g) => g.items.map((r) => ({ valeur: r, libelle: r, groupe: g.group }))),
];

interface JoueurLite {
  id: string;
  nom: string;
  prenom?: string | null;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  blessure?: any;                 // si edit, sinon undefined = creation
  joueurs: JoueurLite[];
  joueurId?: string;              // pre-fixe si appele depuis fiche joueur
}

export function BlessureModal({ open, onClose, onSaved, blessure, joueurs, joueurId: lockedJoueurId }: Props) {
  const isEdit = !!blessure?.id;
  const today = aujourdhuiIso();
  const optionsJoueurs = useMemo<OptionSelect[]>(() => [
    { valeur: "", libelle: "— Sélectionne —" },
    ...joueurs
      .slice()
      .sort((a, b) => `${a.prenom ?? ""} ${a.nom}`.localeCompare(`${b.prenom ?? ""} ${b.nom}`))
      .map((j) => ({ valeur: j.id, libelle: `${j.prenom ?? ""} ${j.nom}`.trim() })),
  ], [joueurs]);

  const [form, setForm] = useState<any>({
    joueurId: lockedJoueurId ?? blessure?.joueurId ?? "",
    localisation: blessure?.localisation ?? "",
    dateDebut: blessure?.dateDebut ?? today,
    retourEstime: blessure?.retourEstime ?? "",
    statut: blessure?.statut ?? "Indisponible",
    gravite: blessure?.gravite ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Blessures existantes qui chevauchent celle qu'on saisit (reponse 409).
  const [conflits, setConflits] = useState<any[]>([]);

  // Reset si on rouvre la modale sur une nouvelle blessure.
  useEffect(() => {
    if (!open) return;
    setForm({
      joueurId: lockedJoueurId ?? blessure?.joueurId ?? "",
      localisation: blessure?.localisation ?? "",
      dateDebut: blessure?.dateDebut ?? today,
      retourEstime: blessure?.retourEstime ?? "",
      statut: blessure?.statut ?? "Indisponible",
      gravite: blessure?.gravite ?? "",
    });
    setError(null);
    setConflits([]);
  }, [open, blessure, lockedJoueurId, today]);

  const set = (k: string, v: any) => setForm((f: any) => ({ ...f, [k]: v }));

  // Synchronisation reciproque date retour <-> statut "Retabli".
  // - Si on saisit une date de retour : le statut passe a "Retabli"
  //   (la blessure est consideree terminee, peu importe quand).
  // - Si on selectionne le statut "Retabli" sans date de retour : on
  //   pose automatiquement la date du jour.
  // Les deux effets sont controles via setForm direct pour eviter les
  // boucles infinies d'effects qui se rappellent mutuellement.
  const onChangeDateRetour = (v: string) => {
    setForm((f: any) => ({
      ...f,
      retourEstime: v,
      // Si on saisit une date de retour, on passe en Retabli.
      // Si on l'efface, on revient en Indisponible.
      statut: v ? "Retabli" : (f.statut === "Retabli" ? "Indisponible" : f.statut),
    }));
  };
  const onChangeStatut = (v: string) => {
    setForm((f: any) => ({
      ...f,
      statut: v,
      // Statut "Retabli" sans date de retour ? on met aujourd'hui.
      retourEstime: v === "Retabli" && !f.retourEstime ? today : f.retourEstime,
    }));
  };

  const save = async (forcer = false) => {
    setError(null);
    setConflits([]);
    if (!form.joueurId) { setError("Sélectionne un joueur."); return; }
    // A la modification, un compte qui ne voit pas la zone (educateur) la laisse vide : le serveur garde celle qui est enregistree.
    if (!isEdit && !form.localisation) { setError("Sélectionne une région."); return; }
    if (!form.dateDebut) { setError("Date de début requise."); return; }

    // Le nom du joueur n'est pas recopie dans la blessure (minimisation) : il se lit sur sa fiche.
    const payload = {
      joueurId: form.joueurId,
      // A la modification, une valeur inchangee n'est pas renvoyee : une donnee ancienne (hors liste) ne bloque pas l'enregistrement,
      // et un compte qui ne voit pas la zone ne la remplace pas par du vide.
      localisation: (isEdit && form.localisation === (blessure.localisation ?? "")) || !form.localisation ? undefined : form.localisation,
      dateDebut: form.dateDebut || undefined,
      retourEstime: form.retourEstime || undefined,
      statut: (isEdit && form.statut === blessure.statut) || !form.statut ? undefined : form.statut,
      gravite: (isEdit && form.gravite === (blessure.gravite ?? "")) || !form.gravite ? undefined : form.gravite,
      // Confirmation explicite d'un chevauchement deja signale.
      ...(forcer ? { forcer: true } : {}),
    };

    setSaving(true);
    try {
      if (isEdit) await api.updateBlessure(blessure.id, payload);
      else await api.createBlessure(payload);
      onSaved();
      onClose();
    } catch (e: any) {
      if (e instanceof ApiError && e.statut === 409 && e.corps?.code === "BLESSURE_CHEVAUCHANTE") {
        setConflits(e.corps.conflits ?? []);
      } else {
        setError(messageApi(e, "Erreur à la sauvegarde"));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose}>
      <div className="space-y-3 w-full max-w-[32rem]">
        <h2 className="font-display text-xl font-bold text-ink">
          {isEdit ? "Modifier la blessure" : "Ajouter une blessure"}
        </h2>
        {/* Joueur */}
        <Field label="Joueur">
          <Select
            valeur={form.joueurId} onChange={(v) => set("joueurId", v)} disabled={!!lockedJoueurId} ariaLabel="Joueur"
            className="select-fm" options={optionsJoueurs}
          />
        </Field>

        {/* Region */}
        <Field label="Région">
          <Select
            valeur={form.localisation} onChange={(v) => set("localisation", v)} ariaLabel="Région"
            className="select-fm" options={OPTIONS_REGIONS}
          />
        </Field>

        {/* Dates */}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date début">
            <DatePicker valeur={form.dateDebut} onChange={(v) => set("dateDebut", v)} ariaLabel="Date début" className="select-fm"/>
          </Field>
          <Field label="Date retour (si blessure terminée)">
            <DatePicker valeur={form.retourEstime} onChange={onChangeDateRetour} ariaLabel="Date retour" className="select-fm"/>
          </Field>
        </div>

        {/* Statut */}
        <Field label="Statut">
          <Select
            valeur={form.statut} onChange={onChangeStatut} ariaLabel="Statut"
            className="select-fm" options={OPTIONS_STATUTS}
          />
        </Field>

        {/* Gravite */}
        <Field label="Gravité (facultatif)">
          <Select
            valeur={form.gravite} onChange={(v) => set("gravite", v)} ariaLabel="Gravité"
            className="select-fm" options={OPTIONS_GRAVITES}
          />
        </Field>

        <p className="text-[11px] text-faint" data-testid="avertissement-sante">
          Ne note aucun diagnostic ni détail médical : la zone, le statut et les dates suffisent pour suivre la disponibilité du joueur.
        </p>

        {error && (
          <div className="text-xs text-danger bg-danger/10 border border-danger/30 rounded px-3 py-2">
            {error}
          </div>
        )}

        {conflits.length > 0 && (
          <div className="text-xs text-amber bg-amber/10 border border-amber/30 rounded px-3 py-2 space-y-1">
            <div className="font-semibold">
              Cette période chevauche {conflits.length > 1 ? "des blessures existantes" : "une blessure existante"} de ce joueur :
            </div>
            <ul className="list-disc pl-4 text-muted">
              {conflits.map((c) => (
                <li key={c.id}>
                  {c.dateDebut ?? "?"} → {c.retourEstime ?? "en cours"} · {c.statut ?? "statut inconnu"}
                </li>
              ))}
            </ul>
            <div className="text-muted">
              Deux blessures simultanées sont possibles (zones différentes). Vérifie
              qu'il ne s'agit pas d'un doublon avant de confirmer.
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="btn text-xs flex items-center gap-1">
            <X size={11}/> Annuler
          </button>
          <button onClick={() => save(conflits.length > 0)} disabled={saving}
            className="btn btn-accent text-xs flex items-center gap-1">
            <Save size={11}/> {saving
              ? "Sauvegarde..."
              : conflits.length > 0 ? "Enregistrer quand même" : "Enregistrer"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-[10px] uppercase tracking-wider text-faint">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}
