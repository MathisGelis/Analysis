"use client";
// src/features/comptes/components/LienActivation.tsx
//
// Le lien a envoyer a une personne pour qu'elle choisisse son mot de passe. Il n'est montre qu'ici, une fois ; en creer un autre coupe le
// precedent. L'application n'envoie pas d'e-mail : le gestionnaire le colle dans son propre message.

import { useState } from "react";
import { Check, Copy, Link2 } from "lucide-react";

import { api, messageApi } from "@/shared/lib/api";

export async function creerLien(compteId: string): Promise<string> {
  const { jeton } = await api.lienActivation(compteId);
  return `${window.location.origin}/activation/${jeton}`;
}

/** Le lien, avec son bouton de copie. */
export function LienACopier({ lien, pour }: { lien: string; pour: string }) {
  const [etat, setEtat] = useState<"pret" | "copie" | "echec">("pret");
  async function copier() {
    try { await navigator.clipboard.writeText(lien); setEtat("copie"); } catch { setEtat("echec"); }
  }
  return (
    <div className="w-full">
      <div className="flex gap-2">
        <input readOnly value={lien} onFocus={(e) => e.currentTarget.select()} aria-label={`Lien de ${pour}`} className="inp min-w-0 flex-1 text-sm" />
        <button type="button" onClick={() => void copier()} className="btn btn-primary min-h-11 shrink-0">
          {etat === "copie" ? <><Check size={16} aria-hidden /> Copié</> : <><Copy size={16} aria-hidden /> Copier</>}
        </button>
      </div>
      <p role="status" className="mt-1.5 text-sm text-muted">
        {etat === "echec" ? "Copie impossible : sélectionne le lien et copie-le à la main." : "Valable 7 jours, une seule fois. Il ne sera plus affiché ensuite."}
      </p>
    </div>
  );
}

export function BoutonLien({ compteId, pour, libelle = "Créer un lien de connexion" }: { compteId: string; pour: string; libelle?: string }) {
  const [lien, setLien] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [attente, setAttente] = useState(false);
  if (lien) return <LienACopier lien={lien} pour={pour} />;
  async function creer() {
    setAttente(true); setErreur(null);
    try { setLien(await creerLien(compteId)); } catch (e) { setErreur(messageApi(e)); } finally { setAttente(false); }
  }
  return (
    <div>
      <button type="button" onClick={() => void creer()} disabled={attente} className="btn min-h-11"><Link2 size={16} aria-hidden /> {libelle}</button>
      {erreur && <p role="alert" className="mt-1.5 text-sm text-danger">{erreur}</p>}
    </div>
  );
}
