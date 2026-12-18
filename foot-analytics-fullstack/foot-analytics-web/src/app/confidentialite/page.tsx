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
        <h2>Responsable du traitement</h2>
        <p>
          {id.nom ? `${id.nom}${id.adresse ? `, ${id.adresse}` : ""}` : <ACompleter>nom et adresse de l&apos;éditeur</ACompleter>}.
          Contact pour toute question sur vos données : {id.contactRgpd ?? <ACompleter>adresse e-mail dédiée</ACompleter>}.
        </p>
      </section>

      <section>
        <h2>Données traitées et finalités</h2>
        <ul>
          <li><strong>Préparation sportive du club</strong> : effectif (nom, prénom, poste, numéro), statistiques de match,
            cartons et suspensions, séances et presences, plans de jeu.</li>
          <li><strong>Suivi physique et médical</strong> : blessures (zone du corps, gravité, dates, statut) et fatigue estimée. Aucun diagnostic ni commentaire médical n&apos;est enregistré :
            seule la disponibilité du joueur est suivie. La zone et la gravité ne sont visibles que des référents du club ; les autres
            comptes du club ne voient que le statut et les dates.
            Ces données de santé ne sont visibles que des comptes du club qui les a saisies ; elles ne suivent pas un joueur
            qui change de club et ne sortent dans aucune statistique, recherche ni export.</li>
          <li><strong>Analyse du championnat (scouting)</strong> : données des feuilles de match officielles (compositions,
            buts, cartons, arbitres, encadrement), y compris la recherche de joueurs par critères pour le recrutement (poste,
            niveau joué, présence sur les feuilles d'une saison). Ces recherches n'utilisent aucune donnée privée d'un club
            et sont tracées.</li>
          <li><strong>Comptes et sécurité</strong> : identifiant, nom, prénom, rôle, club ; journal d'audit des connexions et
            des opérations sensibles (avec l'adresse IP pour les connexions).</li>
        </ul>
        <p>
          Base légale : intérêt légitime du club à organiser son activité sportive ; pour les données de santé,
          <ACompleter>base légale retenue (consentement explicite du joueur ou de son représentant légal...)</ACompleter>.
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
          Application hébergée en Europe (Francfort pour l'interface et l'API, Irlande pour la base de données) par des
          prestataires dont certains sont établis hors de l'Union européenne
          (<ACompleter>vérifier les garanties de transfert : clauses contractuelles types, Data Privacy Framework</ACompleter>).
          Échanges chiffres (HTTPS), mots de passe hachés, sessions dans des cookies inaccessibles aux scripts, accès
          cloisonnés par club et journalises.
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
          sur vos données. Pour l'exercer, contactez le responsable du traitement (ci-dessus). Vous pouvez aussi introduire
          une réclamation auprès de la CNIL (cnil.fr).
        </p>
      </section>
    </PageLegale>
  );
}
