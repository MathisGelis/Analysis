"use client";
// src/features/accueil/components/EtapeClub.tsx
//
// Etape 2 : quel est mon club, et ses couleurs. Le club se choisit une fois ; les couleurs se changent toujours, et une couleur choisie a
// la main n'est plus jamais remplacee par une feuille.

import { useState } from "react";

import { ClubBadge } from "@/features/clubs/components/ClubBadge";
import { Maillot } from "@/features/clubs/components/Maillot";
import { ClubsProvider } from "@/features/clubs/lib/clubs-context";
import { pluriel, type EtatAccueil } from "@/features/accueil/lib/accueil";
import { api, messageApi } from "@/shared/lib/api";
import type { Club } from "@/shared/lib/types";

import { EnTete, Pied, type PropsEtape } from "./AccueilClub";

async function designer(clubId: string): Promise<EtatAccueil> {
  const r = await fetch("/api/session/club", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clubId }) });
  const corps = await r.json().catch(() => null);
  if (!r.ok) throw new Error(corps?.message ?? "Le club n'a pas pu être choisi.");
  return corps;
}

const hexa = (c: string | null | undefined, defaut: string) => (c && /^#[0-9a-f]{6}$/i.test(c) ? c : defaut);

export function EtapeClub({ etat, setEtat, suivante, precedente }: PropsEtape) {
  const clubs = etat.club ? [etat.club] : etat.clubs;
  const [choix, setChoix] = useState<string | null>(etat.club?.id ?? (clubs.length === 1 ? clubs[0].id : null));
  /** Couleurs changees a la main ; tant qu'il n'y en a pas, celles lues sur les feuilles restent maitresses. */
  const [couleurs, setCouleurs] = useState<{ couleur: string; couleur2: string } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const club = clubs.find((c) => c.id === choix) ?? null;
  const couleur = couleurs?.couleur ?? hexa(club?.couleur, "#2f6fb0");
  const couleur2 = couleurs?.couleur2 ?? hexa(club?.couleur2, "#ffffff");
  const apercu = clubs.map((c) => (c.id === choix ? { ...c, couleur, couleur2, couleursSource: "manuel" } : c)) as unknown as Club[];

  async function valider() {
    if (!club) return;
    setEnvoi(true); setErreur(null);
    try {
      let suite = etat.club ? etat : await designer(club.id);
      if (couleurs) {
        await api.updateClub(club.id, { nom: club.nom, ...couleurs });
        if (suite.club) suite = { ...suite, club: { ...suite.club, ...couleurs } };
      }
      setEtat(suite);
      suivante();
    } catch (e) {
      setErreur(messageApi(e));
      setEnvoi(false);
    }
  }

  return (
    <ClubsProvider clubs={apercu}>
      <EnTete titre={etat.club ? "Les couleurs de votre club" : "Lequel est votre club ?"}>
        {etat.club ? "Elles habillent l'écusson et les maillots dans toute l'application"
          : "Ces clubs reviennent sur vos feuilles. Le vôtre est en principe sur chacune d'elles"}
      </EnTete>

      {clubs.length === 0 ? (
        <p className="panel p-5 text-muted">Aucun club ne revient assez souvent sur vos feuilles. Déposez d'abord celles de votre club, sans mélanger avec d'autres.</p>
      ) : (
        <div role="group" aria-label="Votre club" className="grid gap-2.5 sm:grid-cols-2">
          {clubs.map((c) => (
            <button key={c.id} type="button" aria-pressed={c.id === choix} disabled={!!etat.club} onClick={() => { setChoix(c.id); setCouleurs(null); }}
              className={`flex min-h-16 items-center gap-3 rounded-xl border bg-panel p-3 text-left ${c.id === choix ? "border-accent ring-1 ring-accent" : "border-line enabled:hover:border-line2"}`}>
              <ClubBadge clubId={c.id} size={36} />
              <span className="min-w-0"><b className="block font-medium text-ink">{c.nom}</b><span className="text-sm text-muted">{pluriel(c.feuilles, "feuille")}</span></span>
            </button>
          ))}
        </div>
      )}
      {!etat.club && clubs.length > 0 && <p className="mt-3 text-sm text-muted">Ce choix est définitif : pour le corriger ensuite, il faudra nous écrire</p>}

      {club && (
        <section className="panel mt-4 p-5" aria-label="Couleurs du club">
          <h2 className="font-display text-xl font-semibold text-ink">Vos couleurs</h2>
          <div className="mt-3 flex flex-wrap items-center gap-x-8 gap-y-4">
            <Maillot clubId={club.id} numero={10} taille={96} />
            {([["Maillot", couleur, (v: string) => setCouleurs({ couleur: v, couleur2 })], ["Col et manches", couleur2, (v: string) => setCouleurs({ couleur, couleur2: v })]] as const).map(([libelle, valeur, changer]) => (
              <label key={libelle} className="flex cursor-pointer items-center gap-3 text-ink">
                <input type="color" value={valeur} onChange={(e) => changer(e.target.value)} className="h-11 w-14 cursor-pointer rounded-lg border border-line bg-panel p-1" />{libelle}
              </label>
            ))}
          </div>
          <p className="mt-3 text-sm text-muted">Une couleur choisie à la main n'est plus jamais remplacée par un import</p>
        </section>
      )}

      <Pied retour={precedente} suite={() => void valider()} bloque={!club || envoi} erreur={erreur} />
    </ClubsProvider>
  );
}
