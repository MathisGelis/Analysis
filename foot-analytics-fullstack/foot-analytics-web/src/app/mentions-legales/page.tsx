// src/app/mentions-legales/page.tsx
//
// Mentions legales : publiques. L'identite de l'editeur vient des variables LEGAL_* (features/legal/lib/identite.ts) ; ce qui
// manque reste « a completer » a l'ecran.

import { ACompleter, PageLegale } from "@/features/legal/components/PageLegale";
import { identiteEditeur } from "@/features/legal/lib/identite";

export const metadata = { title: "Mentions légales · Foot Analytics" };

export default function MentionsLegales() {
  const id = identiteEditeur();
  const ou = (v: string | null, manque: string) => v ?? <ACompleter>{manque}</ACompleter>;
  return (
    <PageLegale titre="Mentions légales" majLe="octobre 2026">
      <section>
        <h2>Éditeur</h2>
        <ul>
          <li>Éditeur : {ou(id.nom, "nom, raison sociale ou nom de l'association")}{id.forme ? `, ${id.forme}` : ""}.</li>
          <li>Adresse : {ou(id.adresse, "adresse postale")}.</li>
          <li>Immatriculation : {ou(id.immatriculation, "SIRET, RCS ou numéro RNA")}.</li>
          <li>Contact : {ou(id.contactRgpd, "adresse e-mail")}.</li>
          <li>Directeur de la publication : {ou(id.directeurPublication, "nom")}.</li>
        </ul>
      </section>
      <section>
        <h2>Hébergement</h2>
        <ul>
          <li>Interface : Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis (vercel.com) ; exécution en région Francfort (fra1).</li>
          <li>API : Render Services, Inc., 525 Brannan Street, Suite 300, San Francisco, CA 94107, États-Unis (render.com) ; région Francfort.</li>
          <li>Base de données : Supabase, Inc., 970 Toa Payoh North #07-04, Singapour 318992 (supabase.com) ; région Irlande (eu-west-1).</li>
        </ul>
      </section>
      <section>
        <h2>Nature du service</h2>
        <p>
          Outil privé d'analyse et de suivi destiné aux staffs des clubs, accessible sur invitation. Les statistiques,
          scores et prédictions affichés sont une aide à la décision, non contraignante : ils ne remplacent pas
          l'appréciation du staff.
        </p>
      </section>
      <section>
        <h2>Données personnelles</h2>
        <p>Voir la politique de confidentialité.</p>
      </section>
    </PageLegale>
  );
}
