// src/app/joueurs-et-parents/page.tsx
//
// Page d'information des joueurs et de leurs parents (publique, sans connexion) : pourquoi leurs donnees sont traitees,
// qui les voit, combien de temps elles sont gardees, et comment exercer leurs droits. Complete la politique de
// confidentialite en langage simple. Aucun cookie ni traceur ajoute.

import Link from "next/link";

import { ACompleter, PageLegale } from "@/features/legal/components/PageLegale";
import { identiteEditeur } from "@/features/legal/lib/identite";

export const metadata = { title: "Joueurs et parents · Foot Analytics" };

export default function JoueursEtParents() {
  const id = identiteEditeur();
  const contact = id.contactRgpd ?? <ACompleter>adresse e-mail dédiée</ACompleter>;
  return (
    <PageLegale titre="Joueurs et parents : vos données" majLe="décembre 2026">
      <section>
        <p>
          Les staffs des clubs utilisent Foot Analytics pour préparer leurs matchs et suivre leur effectif. Si tu joues au football
          en amateur, ou si ton enfant joue, des informations sur toi peuvent s&apos;y trouver. Cette page explique lesquelles, pourquoi,
          qui peut les voir et comment agir. Pour le détail juridique, lis la <Link href="/confidentialite" className="text-accent underline">politique de confidentialité</Link>.
        </p>
      </section>

      <section>
        <h2>Qui s&apos;occupe de tes données</h2>
        <p>
          <strong>Ton club</strong> est responsable des informations de son effectif (présences, blessures, séances) : il les saisit
          dans l&apos;outil, et seuls les comptes de ton club y accèdent. <strong>L&apos;éditeur de l&apos;outil</strong> agit pour lui, et
          est responsable de la base des feuilles de match de la compétition et des comptes. Qui fait quoi, en détail :
          <Link href="/confidentialite" className="text-accent underline"> politique de confidentialité</Link>. Pour tes droits, voir « Comment agir ».
        </p>
      </section>

      <section>
        <h2>Quelles informations</h2>
        <ul>
          <li><strong>Ton club</strong> : nom, prénom, poste, numéro, date de naissance, numéro de licence, morphologie, statistiques
            de match, cartons, présence aux séances, commentaires du staff, ainsi que des estimations calculées (note indicative,
            profil de discipline, fatigue). Ces informations ne sont visibles que de ton club.</li>
          <li><strong>Ta disponibilité</strong> : si tu es blessé, la zone du corps, la gravité, les dates et le statut. Aucun
            diagnostic ni commentaire médical n&apos;est enregistré. Seuls les référents de ton club voient la zone et la gravité.</li>
          <li><strong>Les feuilles de match officielles</strong> : si tu figures sur la feuille d&apos;un match, tes nom, prénom,
            poste et cartons sont lus par l&apos;application, même si ton club n&apos;utilise pas Foot Analytics. Ces feuilles sont
            déjà publiques dans les compétitions. Le fichier PDF n&apos;est jamais conservé.</li>
        </ul>
      </section>

      <section>
        <h2>Pourquoi</h2>
        <p>
          Pour que le staff prépare les entraînements et les matchs, et pour analyser les adversaires et repérer des joueurs du
          championnat (recrutement). Les chiffres calculés (fatigue, estimations) sont des aides : aucune décision n&apos;est prise par
          un calcul seul, un humain décide toujours.
        </p>
      </section>

      <section>
        <h2>Qui voit quoi</h2>
        <ul>
          <li><strong>Ton club</strong> voit les informations de ton club, sauf la zone et la gravité d&apos;une blessure, réservées aux
            référents du club.</li>
          <li><strong>Un autre club</strong> ne voit que ton identité sportive (nom, prénom, poste), tes statistiques de match, tes
            cartons et ton historique de clubs. Jamais ta date de naissance, ta licence, ta santé, ta fatigue, ni les notes ou
            commentaires du staff.</li>
        </ul>
      </section>

      <section>
        <h2>Si tu as moins de 15 ans</h2>
        <p>
          Pour les autres clubs, tu n&apos;apparais que sous ton prénom et l&apos;initiale de ton nom. On ne peut pas te retrouver par ton
          nom, ni par la recherche de joueurs, ni dans le comparateur. Ce n&apos;est pas un anonymat complet : quelqu&apos;un qui te connaît et sait dans quel club tu joues peut te
          reconnaître. Tes parents ou représentants légaux peuvent exercer tes droits à ta place, y compris pour demander plus de discrétion.
        </p>
      </section>

      <section>
        <h2>Combien de temps</h2>
        <ul>
          <li>Blessures : 1 an après la fin de la saison où elles ont commencé (ton nom disparaît aussi des blessures notées sur les
            feuilles de match).</li>
          <li>Fiche d&apos;un joueur sans match, sans équipe ni blessure depuis 5 saisons : anonymisée, il ne reste que des statistiques sans nom.</li>
          <li>Anciens matchs (plus de 5 saisons) : les noms sont retirés, les scores restent.</li>
        </ul>
      </section>

      <section>
        <h2>Comment agir</h2>
        <p>
          Tu peux demander à voir tes données, les corriger, les effacer, limiter leur usage ou t&apos;y opposer, et contester un calcul
          qui te concerne. Écris à : {contact}. Indique ton nom, ton club et, si tu es mineur, qui te représente. Ta demande reçoit
          une référence, et une personne (jamais un calcul) te répond sous un mois, prolongeable de deux mois si elle est complexe.
          Le staff peut aussi signaler une erreur sur ta fiche depuis l&apos;application. Tu peux enfin saisir la CNIL (cnil.fr).
        </p>
      </section>
    </PageLegale>
  );
}
