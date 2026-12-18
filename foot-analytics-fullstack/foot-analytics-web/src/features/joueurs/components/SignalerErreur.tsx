"use client";

// src/features/joueurs/components/SignalerErreur.tsx
//
// « Signaler une erreur » sur une fiche joueur : le staff choisit ce qui semble faux (une categorie, pas de texte libre) ;
// l'administrateur recoit un signalement avec une reference et un delai de reponse d'un mois.

import { useState } from "react";
import { Flag } from "lucide-react";

import { api, messageApi } from "@/shared/lib/api";
import { useFeedback } from "@/shared/lib/feedback-context";
import { Modal } from "@/shared/ui/Modal";
import { Select } from "@/shared/ui/Select";
import { CATEGORIES_SIGNALEMENT } from "@/features/droits/lib/demandes";

export function SignalerErreur({ joueurId }: { joueurId: string }) {
  const { notifier } = useFeedback();
  const [ouvert, setOuvert] = useState(false);
  const [categorie, setCategorie] = useState("statistiques");
  const [enCours, setEnCours] = useState(false);

  async function envoyer() {
    setEnCours(true);
    try {
      const r = await api.signalerErreurJoueur(joueurId, categorie);
      notifier.succes(`Signalement enregistré (${r.reference}). Une personne y répond sous un mois.`);
      setOuvert(false);
    } catch (e) {
      notifier.erreur(messageApi(e, "Signalement impossible"));
    } finally {
      setEnCours(false);
    }
  }

  return (
    <>
      <button type="button" className="inline-flex items-center gap-1 text-[11px] text-faint hover:text-ink hover:underline" onClick={() => setOuvert(true)} data-testid="signaler-erreur">
        <Flag size={12} aria-hidden /> Signaler une erreur
      </button>
      <Modal open={ouvert} onClose={() => setOuvert(false)} titre="Signaler une erreur" maxWidth="max-w-md">
        <div className="space-y-3 text-sm text-muted" data-testid="signaler-erreur-modal">
          <h2 className="font-display text-lg font-bold text-ink">Signaler une erreur</h2>
          <p>Indique ce qui te semble faux sur cette fiche. Une personne vérifie et répond sous un mois. N&apos;écris aucune donnée personnelle ici : le signalement ne contient qu&apos;une catégorie.</p>
          <label className="block"><span className="mb-1 block text-[11px] uppercase tracking-wider text-faint">Ce qui est faux</span>
            <Select valeur={categorie} onChange={setCategorie} ariaLabel="Catégorie de l'erreur" options={CATEGORIES_SIGNALEMENT.map((c) => ({ valeur: c.id, libelle: c.libelle }))} />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={() => setOuvert(false)}>Annuler</button>
            <button type="button" className="btn btn-primary" onClick={() => void envoyer()} disabled={enCours}>Envoyer</button>
          </div>
        </div>
      </Modal>
    </>
  );
}
