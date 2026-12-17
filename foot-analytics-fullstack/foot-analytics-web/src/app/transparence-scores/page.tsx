// src/app/transparence-scores/page.tsx
//
// Page publique : tous les chiffres calcules par l'application, ce qu'ils veulent dire, leur provenance et leurs limites.
// Elle est lue depuis le registre features/transparence/lib/scores.ts.

import { PageLegale } from "@/features/legal/components/PageLegale";
import { ProvenanceBadge } from "@/features/transparence/components/ProvenanceBadge";
import { DETAIL_PROVENANCE, LIBELLE_PROVENANCE, SCORES, type Provenance } from "@/features/transparence/lib/scores";

export const metadata = { title: "Comment sont calculés les scores · Foot Analytics" };

const ORDRE: Provenance[] = ["officielle", "saisie", "estimation"];

export default function TransparenceScores() {
  return (
    <PageLegale titre="Comment sont calculés les scores" majLe="décembre 2026">
      <section>
        <p>
          Foot Analytics affiche des données et des chiffres calculés. Chaque chiffre porte une pastille qui dit d'où il vient, et
          un bouton « i » qui explique son calcul. Les estimations sont des aides : jamais une vérité objective, jamais une décision.
          Le choix reste toujours humain, celui du staff.
        </p>
      </section>
      <section>
        <h2>D'où viennent les données</h2>
        <ul>
          {ORDRE.map((p) => (
            <li key={p}><strong>{LIBELLE_PROVENANCE[p]}</strong> : {DETAIL_PROVENANCE[p]}</li>
          ))}
        </ul>
      </section>
      {SCORES.map((s) => (
        <section key={s.id} id={s.id} data-testid={`score-${s.id}`}>
          <h2 className="flex items-center gap-2">{s.libelle} <ProvenanceBadge provenance={s.provenance} /></h2>
          <p>{s.explication}</p>
          <p><strong>Comment il est calculé.</strong> {s.methode}</p>
          <p><strong>À garder en tête.</strong> {s.limites}</p>
        </section>
      ))}
      <section>
        <h2>Tes droits</h2>
        <p>
          Les chiffres calculés ne décident rien tout seuls. Pour toute question sur un calcul, ou pour faire corriger une donnée,
          écris à l'adresse indiquée dans la <a href="/confidentialite" className="text-accent underline">politique de confidentialité</a>.
        </p>
      </section>
    </PageLegale>
  );
}
