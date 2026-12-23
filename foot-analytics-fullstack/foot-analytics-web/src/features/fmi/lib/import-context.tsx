"use client";
// src/features/fmi/lib/import-context.tsx
//
// Fournit le store des imports FMI (voir import-store.ts) a toute l'application : la liste et les envois survivent
// a la navigation. Monte dans le layout, sous SessionProvider.

import { createContext, useContext, useEffect, useRef, useSyncExternalStore } from "react";

import { api } from "@/shared/lib/api";
import { useUtilisateur } from "@/features/auth/lib/session-context";
import { reconstruireApresImport } from "./reconstruire-si-admin";
import { createImportStore, type ImportState, type ImportStore } from "./import-store";

const Ctx = createContext<ImportStore | null>(null);

const ETAT_SERVEUR: ImportState = { items: [], busy: false, progression: null, derive: null };

export function ImportProvider({ children }: { children: React.ReactNode }) {
  const utilisateur = useUtilisateur();
  const utilisateurRef = useRef(utilisateur);
  utilisateurRef.current = utilisateur;
  const storeRef = useRef<ImportStore | null>(null);
  if (storeRef.current === null) {
    storeRef.current = createImportStore({
      importer: (file) => api.importFmi(file, false),
      rebuild: (feuillesImportees) => reconstruireApresImport(utilisateurRef.current, feuillesImportees),
      ownerId: utilisateur?.id ?? null,
    });
  }
  const store = storeRef.current;

  // Connexion, deconnexion ou changement de compte : la liste de l'ancien compte est effacee.
  const ownerId = utilisateur?.id ?? null;
  useEffect(() => { store.setOwner(ownerId); }, [store, ownerId]);

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

/** Etat des imports + actions. A utiliser sous ImportProvider. */
export function useImports() {
  const store = useContext(Ctx);
  if (!store) throw new Error("useImports doit etre utilise sous ImportProvider");
  const state = useSyncExternalStore(store.subscribe, store.getState, () => ETAT_SERVEUR);
  return { ...state, enqueue: store.enqueue, rebuildNow: store.rebuildNow };
}
