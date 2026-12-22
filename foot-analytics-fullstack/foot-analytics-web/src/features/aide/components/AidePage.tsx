// src/features/aide/components/AidePage.tsx
"use client";

// Aide : questions frequentes et pas-a-pas, avec recherche. Le contenu vient de lib/aide.ts.

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";

import { AIDE, chercherAide, THEMES } from "@/features/aide/lib/aide";

export default function AidePage() {
  const [requete, setRequete] = useState("");
  const trouvees = useMemo(() => chercherAide(requete), [requete]);

  return (
    <div className="space-y-6 fade-up max-w-3xl">
      <header className="space-y-2">
        <h1 className="font-display text-2xl font-bold text-ink">Questions fréquentes</h1>
        <label className="relative block">
          <span className="sr-only">Rechercher dans l&apos;aide</span>
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" aria-hidden />
          <input
            type="search"
            className="inp w-full pl-9"
            placeholder="Rechercher une question"
            value={requete}
            onChange={(e) => setRequete(e.target.value)}
            data-testid="aide-recherche"
          />
        </label>
      </header>

      {trouvees.length === 0 && (
        <p className="text-sm text-muted" role="status" data-testid="aide-vide">Aucune question ne correspond à « {requete} ».</p>
      )}

      {THEMES.map((theme) => {
        const entrees = trouvees.filter((e) => e.theme === theme);
        if (!entrees.length) return null;
        return (
          <section key={theme}>
            <h2 className="titre-bloc mb-1">{theme}</h2>
            <div className="divide-y divide-line border-y border-line">
            {entrees.map((e) => (
              <details key={e.id} className="group py-3" data-testid={`aide-${e.id}`} open={requete.trim() !== "" && trouvees.length <= 3}>
                <summary className="cursor-pointer text-[15px] font-medium text-ink">{e.question}</summary>
                <div className="mt-2 space-y-2 text-sm text-muted">
                  <p>{e.reponse}</p>
                  {e.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={e.image.src} alt={e.image.alt} loading="lazy" width={1280} height={760} className="w-full h-auto rounded-lg border border-line" />
                  )}
                  {e.etapes && (
                    <ol className="list-decimal pl-5 space-y-1">
                      {e.etapes.map((s) => <li key={s}>{s}</li>)}
                    </ol>
                  )}
                  {e.lien && <p><Link href={e.lien.href} className="text-accent underline">{e.lien.libelle}</Link></p>}
                </div>
              </details>
            ))}
            </div>
          </section>
        );
      })}

      <p className="text-sm text-muted">
        Questions sur les données personnelles : <Link href="/joueurs-et-parents" className="text-accent underline">Joueurs et parents</Link>,{" "}
        <Link href="/confidentialite" className="text-accent underline">politique de confidentialité</Link>.
      </p>
      <p className="text-xs text-faint">{AIDE.length} questions.</p>
    </div>
  );
}
