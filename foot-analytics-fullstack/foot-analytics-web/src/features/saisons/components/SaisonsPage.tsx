// src/features/saisons/components/SaisonsPage.tsx
//
// Liste les saisons en base, marque la saison active, permet d'en
// activer une autre ou d'en creer une nouvelle. Composant client pour
// l'interactivite.

import { api } from "@/shared/lib/api";

import { SaisonsManager } from "./SaisonsManager";

export default async function SaisonsPage() {
  const [saisons, equipes, clubs, reconciliation] = await Promise.all([
    api.saisons(), api.equipes(), api.clubs(), api.reconcilierEquipes(false),
  ]);
  return (
    <div className="space-y-6 fade-up">
      <header>
        <h1 className="font-display text-2xl font-bold text-ink">Saisons</h1>
        <p className="mt-1 text-sm text-muted">Gestion multi-saisons</p>
        <p className="text-sm text-muted mt-1">
          La saison "active" est celle utilisée par défaut à l'import et
          dans les vues. Une seule peut être active à un instant donné.
        </p>
      </header>

      <SaisonsManager saisons={saisons} equipes={equipes} clubs={clubs}
        fusionsEnAttente={reconciliation?.fusions ?? []} />
    </div>
  );
}
