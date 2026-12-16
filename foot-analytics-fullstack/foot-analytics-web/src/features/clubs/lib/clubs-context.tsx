"use client";
// Liste des clubs fournie par le layout serveur : ClubBadge connait le nom d'un club a partir de son seul identifiant.
// Un club cree pendant la session est ajoute ici par `useAjouterClub` : ecusson et nom connus sans recharger la page
// (un router.refresh() ferait perdre son etat a la page, ici le mois affiche du calendrier).

import { createContext, useCallback, useContext, useMemo, useState } from "react";

import type { Club } from "@/shared/lib/types";

const Ctx = createContext<Map<string, Club>>(new Map());
const AjoutCtx = createContext<(club: Club) => void>(() => {});

export function ClubsProvider({ clubs, children }: { clubs: Club[]; children: React.ReactNode }) {
  const [ajoutes, setAjoutes] = useState<Club[]>([]);
  const parId = useMemo(() => new Map([...clubs, ...ajoutes].map((c) => [c.id, c])), [clubs, ajoutes]);
  const ajouter = useCallback((club: Club) => setAjoutes((l) => (l.some((c) => c.id === club.id) ? l : [...l, club])), []);
  return (
    <AjoutCtx.Provider value={ajouter}>
      <Ctx.Provider value={parId}>{children}</Ctx.Provider>
    </AjoutCtx.Provider>
  );
}

/** Tous les clubs connus du layout, par identifiant. */
export function useClubsParId(): ReadonlyMap<string, Club> {
  return useContext(Ctx);
}

/** Le club d'identifiant `id`, s'il est connu du layout. */
export function useClub(id: string | null | undefined): Club | undefined {
  const parId = useContext(Ctx);
  return id ? parId.get(id) : undefined;
}

/** Declare un club qui vient d'etre cree : les ecussons et les noms le connaissent aussitot. */
export function useAjouterClub(): (club: Club) => void {
  return useContext(AjoutCtx);
}
