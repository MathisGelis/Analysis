"use client";
// src/app/error.tsx
//
// Erreur de rendu d'une page : la coquille (barre laterale, recherche) reste
// affichee et l'utilisateur peut reessayer ou revenir au dashboard, au lieu
// d'un ecran d'erreur Next brut.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect } from "react";
import { AlertTriangle, Home, RefreshCw } from "lucide-react";

import { debug } from "@/shared/lib/debug";

export default function Erreur({
  error, reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  useEffect(() => { debug("[error.tsx]", error); }, [error]);

  // `reset` seul rejoue le rendu avec les memes donnees deja en erreur : on rafraichit d'abord les donnees du serveur.
  const reessayer = () => startTransition(() => { router.refresh(); reset(); });

  // Les pages appellent l'API : le cas le plus courant est un backend arrete.
  const apiInjoignable = /API \d+|fetch failed|ECONNREFUSED/i.test(error.message ?? "");

  return (
    <div className="max-w-xl mx-auto mt-16 panel p-8 text-center fade-up" role="alert">
      <div className="w-12 h-12 rounded-full bg-danger/15 grid place-items-center mx-auto mb-4">
        <AlertTriangle size={22} className="text-danger" />
      </div>
      <div className="h-section">Erreur</div>
      <h1 className="font-display text-2xl font-bold text-ink mt-1">
        Cette page n'a pas pu s'afficher
      </h1>
      <p className="text-sm text-muted mt-3 leading-relaxed">
        {apiInjoignable
          ? "Le serveur de données ne répond pas correctement. Vérifie que l'API tourne (par défaut sur le port 4000), puis reessaie."
          : "Le chargement a échoué, souvent parce que le serveur ne répond pas encore. Réessayer suffit souvent."}
      </p>
      {error.digest && (
        <p className="text-[11px] text-faint font-mono mt-2">Référence : {error.digest}</p>
      )}
      <div className="flex items-center justify-center gap-2 mt-6">
        <button onClick={reessayer} className="btn btn-accent">
          <RefreshCw size={14} /> Réessayer
        </button>
        <Link href="/" className="btn btn-ghost">
          <Home size={14} /> Dashboard
        </Link>
      </div>
    </div>
  );
}
