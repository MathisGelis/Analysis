"use client";
// src/features/accueil/components/EtapeEquipes.tsx
//
// Etape 3 : les equipes a suivre. En suivre une rattache ses joueurs : suivi medical et presences marchent tout de suite.

import { useState } from "react";

import { equipesCochees, pluriel } from "@/features/accueil/lib/accueil";
import { api, messageApi } from "@/shared/lib/api";

import { EnTete, Pied, type PropsEtape } from "./AccueilClub";

export function EtapeEquipes({ etat, setEtat, suivante, precedente }: PropsEtape) {
  const [cochees, setCochees] = useState(() => equipesCochees(etat.equipes));
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function valider() {
    setEnvoi(true); setErreur(null);
    try {
      setEtat(await api.suivreEquipes([...cochees]));
      suivante();
    } catch (e) {
      setErreur(messageApi(e));
      setEnvoi(false);
    }
  }

  return (
    <>
      <EnTete titre="Vos équipes de la saison">
        Gardez cochées celles que vous voulez suivre : leurs joueurs entrent dans l'effectif, le suivi médical et les présences
      </EnTete>
      {etat.equipes.length === 0 ? (
        <p className="panel p-5 text-muted">Aucune équipe de championnat trouvée dans vos feuilles.</p>
      ) : (
        <ul className="panel px-5 py-2">
          {etat.equipes.map((e) => (
            <li key={e.id} className="border-b border-line last:border-0">
              <label className={`flex flex-wrap items-center gap-x-4 gap-y-1 py-4 ${e.suivie ? "" : "cursor-pointer"}`}>
                <input type="checkbox" checked={cochees.has(e.id)} disabled={e.suivie} className="h-6 w-6 shrink-0 accent-[rgb(var(--accent-strong))]"
                  onChange={(x) => setCochees((s) => { const n = new Set(s); if (x.target.checked) n.add(e.id); else n.delete(e.id); return n; })} />
                <span className="min-w-0 flex-1">
                  <b className="block font-display text-xl font-semibold leading-6 text-ink">{e.nom}</b>
                  <span className="text-sm text-muted">{e.saison && `Saison ${e.saison}`}{e.suivie && ", déjà suivie"}</span>
                </span>
                <span className="tabular-nums text-muted">{pluriel(e.feuilles, "feuille")}, {pluriel(e.joueurs, "joueur")}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-sm text-muted">Une équipe manque ? Déposez une de ses feuilles, elle apparaîtra ici</p>
      <Pied retour={precedente} suite={() => void valider()} bloque={envoi || cochees.size === 0} erreur={erreur} />
    </>
  );
}
