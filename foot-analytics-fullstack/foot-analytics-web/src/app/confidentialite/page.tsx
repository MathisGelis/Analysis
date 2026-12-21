// src/app/confidentialite/page.tsx
//
// Politique de confidentialite : publique (sans connexion), liee depuis l'ecran de connexion, la coquille et les fiches
// joueurs. Les informations propres a l'exploitant (responsable de traitement, contact, durees) sont a completer.

import Link from "next/link";

import { ACompleter, PageLegale } from "@/features/legal/components/PageLegale";
import { COOKIES } from "@/features/legal/lib/legal";
import { identiteEditeur } from "@/features/legal/lib/identite";

export const metadata = { title: "Confidentialité · Foot Analytics" };

export default function Confidentialite() {
  const id = identiteEditeur();
  return (
    <PageLegale titre="Politique de confidentialité" majLe="décembre 2026">
      <p className="rounded-lg border border-line p-3 text-xs">
        Tu es joueur ou parent ? Une <Link href="/joueurs-et-parents" className="text-accent underline">page en langage simple</Link> explique
        ce qui est enregistré sur toi et comment agir.
      </p>

      <section>
        <h2>Qui est responsable de quoi</h2>
        <p>
          Foot Analytics fait trois choses distinctes, et le rôle de l&apos;éditeur n&apos;est pas le même dans chacune.
          Éditeur : {id.nom ? `${id.nom}${id.adresse ? `, ${id.adresse}` : ""}` : <ACompleter>nom et adresse de l&apos;éditeur</ACompleter>}.
          Contact pour toute question sur vos données : {id.contactRgpd ?? <ACompleter>adresse e-mail dédiée</ACompleter>}.
        </p>
        <ul>
          <li><strong>Gestion du club</strong> (effectif, présences, blessures, séances, plans de jeu) : <strong>le club est responsable
            du traitement</strong> pour son effectif ; l&apos;éditeur est son <strong>sous-traitant</strong>. Il n&apos;agit que sur instruction
            du club, dans le cadre d&apos;un contrat de sous-traitance.</li>
          <li><strong>Base de la compétition</strong> (feuilles de match officielles, comparaisons entre clubs) : <strong>l&apos;éditeur est
            responsable du traitement</strong> pour cette activité ; les clubs utilisateurs reçoivent ces données selon les règles de
            la section « Qui voit quoi ».</li>
          <li><strong>Comptes, sécurité et abonnement</strong> : <strong>l&apos;éditeur est responsable du traitement</strong>.
            Aucun paiement en ligne n&apos;est géré dans l&apos;application aujourd&apos;hui ; ce paragraphe sera complété à l&apos;ouverture
            d&apos;un abonnement <ACompleter>données de facturation, durée, base légale</ACompleter>.</li>
        </ul>
        <p>
          <ACompleter>répartition des rôles à confirmer par le conseil juridique avant la mise en service</ACompleter>.
        </p>
      </section>

      <section>
        <h2>Gestion du club : données et finalités</h2>
        <ul>
          <li><strong>Préparation sportive du club</strong> : effectif (nom, prénom, poste, numéro), statistiques de match,
            cartons et suspensions, séances et présences, plans de jeu.</li>
          <li><strong>Suivi physique et médical</strong> : blessures (zone du corps, dates, statut) et fatigue estimée. Aucun diagnostic ni commentaire médical n&apos;est enregistré :
            seule la disponibilité du joueur est suivie, et les autres champs de texte libre (commentaires, bilans, consignes)
            rappellent qu&apos;ils ne doivent contenir aucune information de santé. La zone, les dates et le statut ne sont visibles que des comptes qui gèrent
            l&apos;équipe du joueur (éducateur attitré, référent du club).
            Ces données de santé ne sont visibles que des comptes du club qui les a saisies ; elles ne suivent pas un joueur
            qui change de club et ne sortent dans aucune statistique, recherche ni export.</li>
        </ul>
        <p>
          Le club choisit sa base légale et informe ses joueurs (et leurs parents pour les mineurs) : intérêt légitime du club à
          organiser son activité sportive ; pour les données de santé,
          <ACompleter>base légale retenue (consentement explicite du joueur ou de son représentant légal...)</ACompleter>.
        </p>
      </section>

      <section>
        <h2>Base de la compétition : données et finalités</h2>
        <p>
          Données des feuilles de match officielles (compositions, buts, cartons, arbitres, encadrement), y compris la recherche de
          joueurs par critères pour le recrutement (poste, niveau joué, présence sur les feuilles d&apos;une saison). Ces recherches
          n&apos;utilisent aucune donnée privée d&apos;un club et sont tracées. Les personnes citées sur une feuille n&apos;ont pas donné
          leurs données à l&apos;éditeur (collecte indirecte) : la page <Link href="/joueurs-et-parents" className="text-accent underline">Joueurs et parents</Link> leur
          explique ce qui est enregistré et comment agir. Base légale : intérêt légitime à préparer les matchs et à repérer des
          joueurs, sur des données déjà publiques dans la compétition <ACompleter>à confirmer avec le conseil juridique</ACompleter>.
        </p>
      </section>

      <section>
        <h2>Comptes et sécurité : données et finalités</h2>
        <p>
          Identifiant, nom, prénom, rôle, club ; journal d&apos;audit des connexions et des opérations sensibles (avec l&apos;adresse IP pour
          les connexions). Finalité : fournir l&apos;accès au service et le protéger. Base légale : exécution du contrat et intérêt
          légitime de sécurité.
        </p>
      </section>

      <section>
        <h2>Calculs, profilage et décisions</h2>
        <p>
          L'application calcule des indicateurs à partir des feuilles de match et des saisies du staff (fatigue estimée, onze et
          système probables, projection d'un match, scores de danger et de chaos d'une équipe, rang dans le comparateur). C'est une
          forme de profilage, au sens du RGPD, à but sportif. Aucune décision n'est prise automatiquement : ces chiffres sont des
          aides, chaque décision (sélection, repos, recrutement) reste prise par une personne du staff. Les évaluations d'un joueur
          (note indicative, profil de discipline, impact négatif d'un joueur sur les points de l'équipe) ne sont visibles que de son club.
          Chaque chiffre est expliqué sur la page <Link href="/transparence-scores" className="text-accent underline">comment sont calculés les scores</Link>.
          Tu peux contester un calcul qui te concerne (voir « Vos droits »).
        </p>
      </section>

      <section>
        <h2>Qui voit quoi</h2>
        <p>
          Les comptes d'un club voient les données de leur club. Un autre club ne voit d'un joueur que son identité
          sportive (nom, prénom, poste), ses statistiques de match, ses cartons et suspensions et son historique de clubs :
          jamais son numéro de licence, sa date de naissance, sa morphologie, ses données de santé, de fatigue ou de
          présence, ni les commentaires du staff, ni les évaluations calculées par l&apos;application (note indicative, profil et
          indice de discipline), qui restent réservées au club du joueur.
        </p>
        <p>
          Un joueur de moins de 15 ans (date de naissance connue, ou équipe U15 et plus jeune) n&apos;apparaît pour un autre club
          que sous son prénom et l&apos;initiale de son nom. Il ne peut pas être retrouvé par son nom, ni par la recherche de
          joueurs par critères, ni dans le comparateur. Ce n&apos;est pas une anonymisation : avec le club et l&apos;équipe, une
          personne qui le connaît peut le reconnaître. C&apos;est une réduction de l&apos;exposition, pas une disparition.
        </p>
      </section>

      <section>
        <h2>Durées de conservation</h2>
        <ul>
          <li>Comptes : désactivés après 12 mois sans connexion (réactivables par un gestionnaire du club).</li>
          <li>Journal d'audit (dont adresses IP de connexion) : 12 mois.</li>
          <li>Sessions : 30 jours sans activité.</li>
          <li>Feuilles de match importées : le fichier PDF n'est jamais conservé, seules les données utiles sont extraites.</li>
          <li>Blessures (données de santé) : supprimées 1 an après la fin de la saison où elles ont commencé, pour suivre les
            récidives d'une saison à l'autre (jamais une blessure encore en cours) ; les blessures notées sur les feuilles de match
            perdent le nom du joueur au même terme.</li>
          <li>Matchs de plus de 5 saisons : les noms, prénoms et licences des joueurs sont retirés des feuilles et du direct ;
            les notes, bilans, observations, plans de jeu et invitations de ces matchs sont supprimés. Les scores restent.</li>
          <li>Équipes de plus de 5 saisons : plans de jeu, saisies de buts et passes et listes de présents aux séances retirés.
            Rapports de scouting de plus de 5 saisons : supprimés.</li>
          <li>Joueurs : une fiche sans match, sans équipe et sans blessure gardée depuis 5 saisons est anonymisée (identité,
            licence, date de naissance, morphologie, poste, commentaires, fatigue, discipline et notes effacés) ; il ne reste
            que des statistiques sans nom.</li>
          <li>Comptes : désactivés après 12 mois sans connexion, puis supprimés 12 mois après leur désactivation, soit environ
            24 mois après la dernière connexion ; leur nom est retiré des exercices qu&apos;ils ont écrits. Les comptes
            d&apos;administration ne sont ni désactivés ni supprimés automatiquement.</li>
          <li>Invitations à saisir un match en direct : supprimées 30 jours après leur expiration. Résultats d&apos;entraînement de l&apos;IA citant des joueurs : vidés après 90 jours. Demandes d&apos;exercice de droits :
            supprimées 3 ans après leur clôture (référence, type et dates, sans nom).</li>
          <li>Personne effacée : après un effacement, des empreintes pseudonymisées (sans nom ni licence, impossibles à relire sans la clé du serveur) sont
            gardées 5 ans, pour qu&apos;une nouvelle importation de la même feuille de match ne ramène pas le nom.</li>
          <li>Entraîneurs et arbitres cités sur les feuilles de match : conservés tant que le service est utilisé (données
            publiques des compétitions).</li>
        </ul>
      </section>

      <section>
        <h2>Hébergement et sécurité</h2>
        <p>
          Application hébergée en Europe : l&apos;interface chez <strong>Vercel</strong> (Francfort), l&apos;API chez <strong>Render</strong>
          (Francfort) et la base de données chez <strong>Supabase</strong> (Irlande). Ces trois prestataires agissent comme
          sous-traitants de l&apos;éditeur, uniquement sur ses instructions, et leurs sociétés sont établies aux États-Unis.
        </p>
        <ul>
          <li><strong>Render</strong> et <strong>Supabase</strong> : accord de traitement des données (DPA) accepté avec leurs conditions
            d&apos;utilisation. Les transferts hors Union européenne reposent sur le Data Privacy Framework (Render) et sur les clauses
            contractuelles types de la Commission européenne (Render si le cadre ne s&apos;applique pas, Supabase). La base de
            données de Supabase et ses sauvegardes restent dans la région choisie (Irlande) ; ses journaux techniques et son
            support peuvent être traités ailleurs.</li>
          <li><strong>Vercel</strong> : accord de traitement des données (DPA) intégré à ses offres Pro et Enterprise, avec les clauses
            contractuelles types de la Commission européenne pour les transferts (droit irlandais). Vercel traite principalement
            les données aux États-Unis. <ACompleter>confirmer l&apos;offre Vercel souscrite</ACompleter>.</li>
          <li>Chaque prestataire publie la liste de ses propres sous-traitants et prévient de tout changement.</li>
        </ul>
        <p>
          Échanges chiffrés (HTTPS), mots de passe hachés, sessions dans des cookies inaccessibles aux scripts, accès
          cloisonnés par club et journalisés.
        </p>
      </section>

      <section>
        <h2>Cookies</h2>
        <p>Uniquement des cookies strictement nécessaires au fonctionnement : aucune mesure d'audience, aucun pixel ni traceur publicitaire.</p>
        <ul>
          {COOKIES.map((c) => (
            <li key={c.nom}><strong>{c.nom}</strong> : {c.finalite} ({c.duree}).</li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Vos droits</h2>
        <p>
          Vous disposez d'un droit d'accès, de rectification, d'effacement, de limitation, d'opposition et de portabilité
          sur vos données. Pour les données de gestion d&apos;un club, adressez-vous d&apos;abord à votre club, qui en est responsable :
          l&apos;éditeur l&apos;aide à répondre (outils d&apos;accès, d&apos;export et d&apos;effacement) et lui transmet toute demande qu&apos;il reçoit.
          Pour la base de la compétition et pour les comptes, écrivez à l&apos;éditeur (contact ci-dessus) : une personne, jamais un calcul,
          vous répond sous un mois. Vous pouvez aussi introduire une réclamation auprès de la CNIL (cnil.fr).
        </p>
      </section>
    </PageLegale>
  );
}
