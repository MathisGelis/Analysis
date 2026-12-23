"use client";
// src/features/accueil/components/EtapeStaff.tsx
//
// Etape 4 : un acces pour chaque educateur, avec un lien a usage unique. Le referent ne connait jamais leurs mots de passe.

import { useEffect, useRef, useState } from "react";

import { useUtilisateur } from "@/features/auth/lib/session-context";
import { BoutonLien, creerLien, LienACopier } from "@/features/comptes/components/LienActivation";
import { prenomNom } from "@/features/accueil/lib/accueil";
import { api, messageApi } from "@/shared/lib/api";
import { Select } from "@/shared/ui/Select";

import { EnTete, Pied, type PropsEtape } from "./AccueilClub";

interface Compte { id: string; prenom: string; nom: string; equipeIds: string[] | null; mustChangePassword: boolean; actif: boolean }

export function EtapeStaff({ etat, suivante, precedente }: PropsEtape) {
  const moi = useUtilisateur();
  const equipes = etat.equipes.filter((e) => e.suivie);
  const [comptes, setComptes] = useState<Compte[]>([]);
  const [liens, setLiens] = useState<Record<string, string>>({});
  const [saisie, setSaisie] = useState("");
  const [equipeId, setEquipeId] = useState(equipes[0]?.id ?? "");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const champ = useRef<HTMLInputElement>(null);

  useEffect(() => { api.utilisateurs().then(setComptes).catch(() => undefined); }, []);

  async function ajouter(e: React.FormEvent) {
    e.preventDefault();
    const personne = prenomNom(saisie);
    if (!personne) { setErreur("Écrivez le prénom puis le nom."); champ.current?.focus(); return; }
    setEnvoi(true); setErreur(null);
    try {
      const cree: Compte = await api.createUtilisateur({ ...personne, role: "user", equipeIds: equipeId ? [equipeId] : [], toutesSaisons: false, saisonIds: [] });
      setComptes((l) => [...l, cree]);
      setSaisie("");
      const lien = await creerLien(cree.id);
      setLiens((l) => ({ ...l, [cree.id]: lien }));
    } catch (x) {
      setErreur(messageApi(x));
    } finally {
      setEnvoi(false);
      champ.current?.focus();
    }
  }

  const equipeDe = (c: Compte) => {
    const noms = etat.equipes.filter((e) => c.equipeIds?.includes(e.id)).map((e) => e.nom);
    return c.equipeIds?.length ? noms.join(", ") || "Autre saison" : "Tout le club";
  };

  return (
    <>
      <EnTete titre="Donnez l'accès à votre staff">Un éducateur ne voit que les équipes que vous lui attribuez</EnTete>

      <form onSubmit={(e) => void ajouter(e)} className="grid items-end gap-3 sm:grid-cols-[1.2fr_1fr_auto]">
        <label className="block text-sm text-muted">Prénom et nom
          <input ref={champ} value={saisie} onChange={(e) => setSaisie(e.target.value)} maxLength={120} autoComplete="off" placeholder="Dominique Ferrer" className="inp mt-1 h-11 text-base" />
        </label>
        <div className="text-sm text-muted">Équipe
          <Select className="inp mt-1 h-11 text-base" valeur={equipeId} onChange={setEquipeId} ariaLabel="Équipe de l'éducateur"
            options={[...equipes.map((e) => ({ valeur: e.id, libelle: e.nom })), { valeur: "", libelle: "Toutes les équipes" }]} />
        </div>
        <button type="submit" className="btn min-h-11 px-5" disabled={envoi}>{envoi ? "Création…" : "Ajouter"}</button>
      </form>
      {erreur && <p role="alert" className="mt-2 text-danger">{erreur}</p>}

      <ul className="panel mt-4 px-5 py-1" aria-label="Accès au club">
        <li className="flex items-center justify-between gap-3 border-b border-line py-3.5 last:border-0">
          <span><b className="block font-medium text-ink">{moi ? `${moi.prenom} ${moi.nom}` : "Vous"}</b><span className="text-sm text-muted">Référent, tout le club</span></span>
          <span className="text-muted">Vous</span>
        </li>
        {comptes.map((c) => (
          <li key={c.id} className="grid gap-3 border-b border-line py-3.5 last:border-0 sm:grid-cols-[1fr_1.3fr] sm:items-center">
            <span><b className="block font-medium text-ink">{c.prenom} {c.nom}</b><span className="text-sm text-muted">Éducateur, {equipeDe(c)}</span></span>
            {liens[c.id] ? <LienACopier lien={liens[c.id]} pour={`${c.prenom} ${c.nom}`} />
              : c.mustChangePassword && c.actif ? <div className="sm:justify-self-end"><BoutonLien compteId={c.id} pour={`${c.prenom} ${c.nom}`} libelle="Nouveau lien" /></div>
              : <span className="text-muted sm:text-right">{c.actif ? "Accès activé" : "Compte désactivé"}</span>}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-muted">Envoyez chaque lien à la bonne personne, par message privé. Elle y choisit son mot de passe, vous ne le connaissez jamais</p>

      <Pied retour={precedente} suite={suivante} libelle={comptes.length ? "Continuer" : "Plus tard"} bloque={envoi} />
    </>
  );
}
