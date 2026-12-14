"use client";
// src/app/global-error.tsx
//
// Derniere barriere : une erreur dans le layout racine lui-meme (error.tsx ne la rattrape pas, il vit sous le layout). Remplace
// toute la page, donc ses propres <html> et <body> ; styles en ligne, la feuille de style de l'application n'est pas garantie.

import { useEffect } from "react";

import { debug } from "@/shared/lib/debug";

export default function ErreurGlobale({
  error, reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => { debug("[global-error.tsx]", error); }, [error]);

  return (
    <html lang="fr">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#0f1117", color: "#e7e9ee" }}>
        <main role="alert" style={{ maxWidth: 480, margin: "15vh auto", padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 22, margin: "0 0 12px" }}>Foot Analytics n'a pas pu s'afficher</h1>
          <p style={{ fontSize: 14, lineHeight: 1.5, opacity: 0.8, margin: "0 0 20px" }}>
            Le chargement a échoué, souvent parce que le serveur ne répond pas encore. Réessayer suffit souvent.
          </p>
          {error.digest && (
            <p style={{ fontSize: 11, opacity: 0.6, fontFamily: "monospace", margin: "0 0 20px" }}>Référence : {error.digest}</p>
          )}
          <button
            onClick={() => reset()}
            style={{ padding: "8px 16px", fontSize: 14, borderRadius: 8, border: "1px solid #4b5563", background: "#1f2430", color: "inherit", cursor: "pointer" }}
          >
            Réessayer
          </button>
        </main>
      </body>
    </html>
  );
}
