# Foot Analytics — sécurité et RGPD (volet technique)

Ce document suit la liste « Tâches techniques RGPD (dev uniquement) » : ce que fait le code, comment c'est vérifié, et
ce qui reste à faire par l'exploitant (réglages d'hébergement, secrets, textes légaux).

## 1. Dépôt Git et secrets

| Point | État |
|---|---|
| `Data/`, feuilles de match réelles, fixture issue d'une vraie feuille, bases SQLite | retirés du suivi, ignorés (`.gitignore`) |
| Fixtures de test | feuille **anonymisée** (`parser/outils/anonymiser_fmi.py`), données de démo fictives |
| Historique | purgé (`git filter-repo`) puis force-push de toutes les branches |
| Garde-fou | `scripts/verifier-depot.sh` (CI + hook `pre-commit` : `git config core.hooksPath .githooks`), gitleaks en CI |
| `npm audit` | en CI (API et front, niveau `moderate`) |

**À faire (exploitant)** : régénérer **tous** les secrets ayant pu exister dans l'historique ou les journaux —
`JWT_SECRET` (Render), mot de passe de la base Supabase (puis `DATABASE_URL`), mots de passe des comptes présents dans les
anciennes bases SQLite (réinitialisation par l'administrateur, qui génère un mot de passe temporaire aléatoire). Chaque
clone existant du dépôt doit être supprimé et recloné (les anciens commits y sont encore).

## 2. Authentification et sessions

- Plus de mot de passe commun : mot de passe **temporaire aléatoire à usage unique** à la création et à la
  réinitialisation, montré une fois au gestionnaire (transmission hors bande) ; il ne sert qu'à choisir un nouveau mot de
  passe (`403 MOT_DE_PASSE_A_CHANGER` partout ailleurs). L'ancien mot de passe commun est refusé à la connexion.
  Compte admin d'une base vide : `ADMIN_INITIAL_PASSWORD`, sinon tiré au hasard et affiché une fois.
- Jetons dans des cookies **HttpOnly / Secure / SameSite=Lax** posés par le **serveur Next** (BFF) : l'API est sur un
  autre site (Render) et un cookie posé par elle serait un cookie tiers, bloqué par les navigateurs. Plus rien dans le
  `localStorage` (les anciennes clés sont effacées au chargement).
- Stockage de l'onglet (`sessionStorage`, vidé à la fermeture de l'onglet et à la déconnexion, `features/auth/lib/auth.ts`) : la liste des
  imports FMI (métadonnées d'affichage), les **derniers critères de la recherche de joueurs** (saison, poste, club, situation : jamais un
  nom ni un résultat, la recherche se relance au retour) et la **pile des pages visitées** (adresses et paramètres, `features/shell/lib/historique.ts`)
  qui sert à la flèche « Retour ». Aucune donnée personnelle n'y est écrite.
- Jeton d'accès 15 min + jeton de rafraîchissement opaque (30 jours glissants), **rotation** à chaque usage, empreintes
  seulement en base (table `sessions`), **rejeu détecté** (toute la famille révoquée).
- **Révocation** : version de jeton par compte (déconnexion de tous les appareils, mot de passe changé, compte désactivé).
- **Limites de débit** (`@nestjs/throttler`) : par compte, par IP et par login sur `/auth/login` ; **verrouillage** 15 min
  après 5 échecs. L'IP réelle est transmise par le BFF avec un secret partagé (`BFF_SECRET`).
- **Politique de mot de passe** : 12 caractères min., pas de mot de passe courant (liste + variantes décorées), ni login,
  prénom ou nom.
- **Comptes inactifs** : éducateurs et référents désactivés après 12 mois sans connexion (entretien quotidien),
  réactivables par un gestionnaire ; les administrateurs ne le sont jamais automatiquement.

## 3. Sécurité de l'API et de l'infrastructure

- `helmet` sur l'API ; front : **CSP par nonce** (aucune ressource externe, `frame-ancestors 'none'`), `nosniff`,
  `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS, `noindex`.
- CORS : plus de `localhost` en production ; le navigateur ne parle qu'au BFF (même origine).
- Postgres : `DB_SSL=verify` + `DB_SSL_CA` pour vérifier le certificat (voir le README de l'API).
- Compte de service à droits minimaux : `foot-analytics-api/sql/role-application.sql` (rôle `foot_app` : lecture et
  écriture des lignes seulement, journal d'audit en ajout seul ; migrations lancées avec le rôle propriétaire).
- RLS activée sur **toutes** les tables, `anon` / `authenticated` sans privilège (vérifié par `migrations.pg.spec.ts`).
- `vercel.json` : région `fra1`. Render : Francfort. Supabase : Irlande.

**À faire (exploitant)** : sur Supabase, désactiver la *Data API*, restreindre l'accès réseau à la base (*Network
Restrictions*) aux adresses de Render si l'offre le permet, vérifier le chiffrement au repos et les **sauvegardes**
(offre avec sauvegardes quotidiennes, restauration testée). Renseigner `BFF_SECRET` (même valeur sur Vercel et Render),
`API_URL` sur Vercel, `TRUST_PROXY=1` sur Render.

## 4. Journaux et audit

- Journaux du serveur sans nom, prénom ni licence (test de non-régression qui capture tous les niveaux de journal).
- **Journal d'audit** en base (`journal_audit`, ajout seul) : connexions et échecs, gestion des comptes, lectures et
  écritures médicales, exports, fiches de joueurs d'autres clubs, imports de feuilles. Lecture réservée à
  l'administrateur (page *Administration > Journal*), purge après 12 mois (fonction `SECURITY DEFINER`).
- **Alertes** : consultations massives de fiches d'autres clubs, recherches avancées en série, exports en série, échecs
  de connexion en rafale ; trace
  dans le journal, message dans les journaux du serveur, et webhook optionnel (`ALERTE_WEBHOOK_URL`).

### Accueil d'un nouveau club et liens d'activation

- Un référent invité « nouveau club » n'a accès qu'à l'import et à l'accueil tant qu'il n'a pas de club (`CLUB_A_CHOISIR`, 403 partout
  ailleurs). Ses imports ne changent rien à ce qui existe (feuilles connues, matchs programmés) et il ne lit aucun match.
- Il choisit seul son club uniquement si tout ce que l'application en sait vient de ses propres feuilles : aucun match importé, programmé
  ou suivi par quelqu'un d'autre, aucun joueur connu d'ailleurs, aucun calendrier relié, aucune saisie d'un staff, aucun compte. Sinon
  l'administrateur valide, en choisissant le club dans la page des comptes. Une fausse feuille n'ouvre donc que ce qu'elle contient.
- Le choix ou la demande est tracé et signalé (`alerte.club_choisi`). En cas d'erreur, l'administrateur change le club du référent ou
  désactive son compte, et vérifie les comptes d'éducateurs qu'il a créés.
- Suivre une équipe y rattache ses joueurs, et ceux qui apparaîtront ensuite sur ses feuilles : ils entrent dans le suivi médical et les
  présences du staff de cette équipe, mineurs compris. Un joueur détaché par le staff n'est jamais rattaché de nouveau automatiquement.
- Un compte peut s'activer par un lien à usage unique, valable 7 jours. La base ne garde que l'empreinte du jeton, effacée à l'expiration.
  Le jeton est dans le fragment de l'adresse (`#`) : il n'atteint ni les journaux du serveur ni ceux de l'hébergeur. Un nouveau lien, une
  réinitialisation, une désactivation, un changement de rôle ou de club coupe le précédent. Le gestionnaire qui crée un lien peut
  techniquement l'ouvrir lui-même : la création et l'ouverture sont tracées.

## 5–6. Données médicales et visibilité entre clubs

- Une blessure appartient au **club qui l'a saisie** : jamais lue par un autre club (`404`), ne suit pas le joueur qui
  change de club, n'entre dans aucune statistique, analyse, recherche, export ni modèle d'IA d'un autre club.
- Une blessure notée sur une **feuille de match** ou en **direct** suit la même portée (club, puis équipe gérée) : un autre club ne la
  reçoit pas. En direct, un compte relit aussi celles qu'il a notées lui-même ; un saisisseur invité ne lit que les siennes.
- Seul un administrateur change les clubs d'un match : sinon un club se mettrait à la place de l'autre pour lire ses blessures.
  Chaque événement du direct garde aussi le club concerné au moment de la saisie (`clubConcerne`) : une feuille ou un calendrier
  qui échange les clubs n'ouvre rien.
- Matrice de visibilité définie à un seul endroit (`features/acces/visibilite.ts`), appliquée par les contrôleurs et par
  un **intercepteur global** sur toutes les réponses : licence, date de naissance, morphologie, santé, fatigue, présences
  et commentaires ne sortent jamais pour un autre club.
- **Évaluations calculées par l'application** (note indicative, profil et score de discipline, indice de discipline de la fiche) :
  réservées au club du joueur, pour **tous** les joueurs, mineurs ou non (`features/acces/visibilite.ts`). Un autre club garde les
  faits (statistiques de match, cartons, suspensions). Les autres estimations affichées sur un joueur d'un autre club (probabilité de
  titularisation, impact « avec / sans », « joueurs clés ») restent à trancher avec les modes de scouting (issue #99).
- Aucune donnée personnelle dans les URL (recherches en `POST`), `noindex`, liste des joueurs un club à la fois,
  recherche par licence limitée à son club, limite de requêtes par compte, détection des parcours massifs.
- **Recherche avancée** (`/recherche`) : critères et résultats limités aux données de championnat (poste, matchs joués,
  équipes) — aucune donnée privée n'est un critère, puisque filtrer dessus la révélerait ; 100 joueurs au plus par
  recherche, saisons fermées au compte refusées, chaque recherche tracée (critères et nombre de résultats, sans nom) et
  alerte au-delà de 40 en 10 minutes. Aucun service d'IA externe : rien ne quitte l'hébergement.
- Conditions d'utilisation versionnées, acceptées à la première connexion (et à chaque nouvelle version).
- `isolation-clubs.http.spec.ts` : toutes les routes de lecture, pour chaque rôle des deux clubs, plus l'export PowerPoint.

## Données de santé : disponibilité seulement

- Une blessure = une zone du corps (liste), un statut (Indisponible, Reprise, Rétabli) et des dates. **Ni gravité, ni texte libre,
  ni diagnostic** : la gravité est supprimée (migration `BlessuresSansGravite`, irréversible par choix, décision de l'éditeur du
  18/12/2026, issue #142) : le champ de commentaire est supprimé (migration `SanteSansTexteLibre`, irréversible
  par choix) et les valeurs sont validées contre des listes (`features/blessures/referentiel-blessures.ts`). Les structures qui valent
  diagnostic (ligament, ménisque) ne sont plus proposées ; les anciennes saisies sont ramenées au genou, ou effacées si elles ne
  correspondent à aucune zone de la liste.
- Zone, statut et dates (début, retour estimé) : les comptes qui **gèrent l'équipe du joueur** (administrateur, référent du club,
  éducateur attitré à l'équipe), pas les éducateurs des autres équipes du club ni les autres clubs (ADR 0003, appliqué à toutes les
  routes de `/blessures`). Depuis le 18/12/2026 la zone n'est plus réservée aux référents : un éducateur doit pouvoir lire « cheville,
  une semaine » pour composer son équipe (besoin d'en connaître). La réponse « chevauchement » ne rend toujours pas la zone.
  À faire valider par le conseil juridique avec la base légale des données de santé (#112, #106).
- **Autres textes libres (#117)** : chaque champ libre qui parle d'un joueur porte la mention « Aucune information de santé ici »
  (`shared/ui/AvertissementSante.tsx`) ; si le texte contient un mot médical évident (entorse, IRM, kiné, traitement…,
  `shared/lib/sante-texte.ts`), la mention devient un avertissement qui renvoie au suivi des blessures. Jamais bloquant, rien
  n'est enregistré du repérage. Champs et limites :

  | Champ | Décision | Limite |
  |---|---|---|
  | Commentaire staff d'un joueur | gardé, raccourci | 200 caractères (était 2000) |
  | Commentaire d'une note d'après-match | gardé, raccourci | 300 (était 500) |
  | Bilan d'après-match (ce qui a marché, à travailler, bilan) | gardé : texte d'équipe | 2000 / 2000 / 4000 |
  | Observations sur l'adversaire (commentaire par joueur) | gardé | 300 |
  | Consignes d'un plan de jeu | gardé | 600 (limite ajoutée côté API) |
  | Description d'un événement du calendrier | gardé | 1000 |
  | Thème d'une séance, objectif d'une séance planifiée | gardés sans mention (libellés courts de travail) | 120 (ajoutée) / 200 |

  Les textes déjà enregistrés plus longs qu'une nouvelle limite restent lisibles et ne bloquent pas la modification d'une
  fiche ou d'une séance : le formulaire ne renvoie le champ que s'il a changé (les consignes et commentaires de note, réécrits
  à chaque fois, sont coupés à la limite). La limite de 300 des observations existait déjà.
  Couverture des droits et de la purge : textes des bilans et observations traités par l'export et l'effacement d'un joueur
  (#104) ; notes et commentaires supprimés avec leur joueur ou avec les matchs de plus de 5 saisons. Limite : le repérage ne
  voit que des mots évidents, il ne remplace pas la vigilance du staff.

## 7–8. Minimisation et pipeline FMI

- Colonnes supprimées : `matchs.pdfUrl`, `blessures.joueurNom`, `blessures.risqueRecidive` ; la localisation d'une
  blessure lue sur une feuille de match n'est plus conservée.
- Import : PDF en mémoire puis dossier temporaire supprimé ; provenance sur chaque match (date, compte importateur) ;
  trace `fmi.import` sans donnée personnelle ; diagnostic brut d'une feuille réservé à l'administrateur.

## Calendrier FFF

- Le serveur ne télécharge que le calendrier public d'équipe de la FFF : adresse normalisée puis vérifiée (HTTPS, hôte
  `media.fff.fr`, chemin `/calendars/AAAA/eq/*.ics`, ni port ni identifiants), sans suivre de redirection, avec délai et taille
  bornés — une adresse saisie ne peut pas faire appeler un autre serveur (SSRF). Le dépôt d'un fichier à la main n'appelle rien.
- Le fichier ne contient que des données d'organisation (date, lieu, clubs, journée), aucune donnée sur des personnes. Chaque
  synchronisation est tracée au journal d'audit (compte, équipe, nombres), sans nom.
- Droits : seuls les comptes qui gèrent l'équipe (administrateur, référent du club, éducateur de l'équipe) l'enregistrent ou la
  synchronisent.

## 9. Mineurs de moins de 15 ans (autres clubs)

- Un joueur d'un autre club est protégé si sa date de naissance le dit (moins de 15 ans), ou, sans date, s'il est aligné cette
  saison dans une équipe U15 ou plus jeune (`features/acces/mineurs.ts`, ensemble recalculé au plus toutes les 5 minutes).
- Les autres clubs ne voient que son prénom et l'initiale de son nom (champ `moins15`), via le filtre de visibilité global ; il
  n'est pas retrouvé par son nom (`POST /joueurs/recherche`), ni par la recherche avancée, ni dans le comparateur.
- Les noms écrits en texte libre (événements des feuilles, listes et phrases du rapport d'avant-match) sont aussi remplacés,
  y compris dans l'export PowerPoint ou PDF, qui ne passe pas par l'intercepteur (`acces/filtre-compte.ts`).
- Une équipe de jeunes reste protégée tant que ses joueurs peuvent encore avoir moins de 15 ans (âge maximal de la catégorie
  augmenté des saisons écoulées). Une date de naissance ne lève jamais la protection d'un joueur aligné en jeunes.
- Limites connues :
  - prénom + initiale reste une donnée personnelle (pseudonyme, pas une anonymisation) ; avec le club et l'équipe,
    l'identification reste possible. **Décision de l'exploitant du 17/12/2026** (ADR 0005) : on garde « Prénom N. » (les
    initiales seules, le numéro de maillot et le masquage total rendent la préparation d'un match contre une équipe de jeunes
    trop difficile) et on reste au seuil de 15 ans (pas d'extension aux moins de 18 ans). À valider par le conseil juridique
    et à rouvrir dans l'analyse d'impact (#113) : le remplacement est centralisé, passer aux initiales ou au masquage ne
    demande pas de changement de modèle de données ;
  - un joueur dont la feuille n'a pas de prénom n'est pas reconnu dans les textes libres (un nom de famille seul ressemble à
    trop d'autres mots), ni un joueur d'un match sans équipe rattachée (`equipeDomId` / `equipeExtId` vides) ;
  - l'ensemble des joueurs protégés est recalculé au plus toutes les 5 minutes, et après chaque écriture sur une fiche de
    joueur, une équipe, un match ou un import de feuilles.

## Registre des violations

`docs/rgpd/breach-register.md` : procédure (72 h), modèle de fiche et incidents enregistrés.

## Durées de conservation

Purge quotidienne (`features/conservation`), tracée au journal d'audit (nombres seulement) :

| Donnée | Durée par défaut | Variable |
|---|---|---|
| Blessures (et blessures des feuilles de match) | 1 an après la fin de la saison où elles ont commencé ; jamais une blessure en cours | `CONSERVATION_SANTE_ANNEES` |
| Noms, licences et motifs sur les feuilles et le direct | retirés après 5 saisons (match sans saison : par sa date) | `CONSERVATION_JOUEUR_SAISONS` |
| Notes, bilans, observations, plans de jeu, invitations d'un match | supprimés après 5 saisons | `CONSERVATION_JOUEUR_SAISONS` |
| Plans de jeu, saisies buts/passes, présents aux séances d'une équipe | retirés après 5 saisons | `CONSERVATION_JOUEUR_SAISONS` |
| Rapports de scouting | supprimés après 5 saisons | `CONSERVATION_JOUEUR_SAISONS` |
| Fiche de joueur sans match, équipe ni blessure gardée | anonymisée après 5 saisons (créée il y a plus d'un an) | `CONSERVATION_JOUEUR_SAISONS` |
| Comptes désactivés | supprimés 12 mois après la désactivation (≈ 24 mois sans connexion ; jamais un administrateur) | `CONSERVATION_COMPTE_DESACTIVE_MOIS` |
| Journal d'audit | 12 mois | `AUDIT_RETENTION_MOIS` |
| Événements du direct d'un match de plus de 5 saisons | noms **et identifiants de joueur** retirés | `CONSERVATION_JOUEUR_SAISONS` |
| Entraînements IA : listes nominatives des résultats | vidées après 90 jours (les mesures restent) | fixe |
| Invitations au direct (libellé = nom ou rôle d'une personne) | supprimées 30 jours après leur expiration | fixe |
| Demandes de droits closes | supprimées 3 ans après la clôture ; une demande ouverte reste | fixe |
| Marqueurs de suppression | 5 ans (voir Droits des personnes) | `CONSERVATION_JOUEUR_SAISONS` |
| Comptes administrateur | jamais supprimés seuls ; ceux sans activité depuis 12 mois sont comptés à chaque passage (`adminsInactifs`) | revue |

- La reconstruction des fiches (dérivation) ignore les lignes anonymisées : les totaux de carrière ne couvrent plus que les
  saisons gardées.
- Suppression d'un compte par la purge : le contenu reste au club, la signature (`auteurId` des bilans, observations, notes,
  événements du direct, exercices ; `createdById` ; signalements) est retirée, comme à l'effacement demandé, ainsi que son nom
  écrit comme auteur d'un rapport de scouting de son club. Une invitation au direct qu'il a créée garde l'identifiant du compte
  jusqu'à sa propre purge (au plus 30 jours après son expiration).
- **Revue des administrateurs** : la purge compte les comptes administrateur sans activité depuis 12 mois (`adminsInactifs`, dans la
  trace `conservation.purge`). Procédure : à chaque revue annuelle (décembre), l'éditeur désactive ceux qui ne servent plus, en
  gardant au moins un administrateur actif ; un administrateur ne se supprime pas automatiquement.
- Exceptions justifiées : entraîneurs et arbitres (voir le tableau des justifications) ; données du module IA (idem) ; le journal
  d'audit garde des identifiants techniques d'un compte supprimé pendant ses 12 mois (preuve de sécurité, sans nom).

`CONSERVATION_SIMULATION=true` compte sans rien modifier (à utiliser au premier déploiement) ; `CONSERVATION_AUTO=false` coupe
la planification. La page de confidentialité reprend les valeurs par défaut : la mettre à jour si une variable est changée.

### Justification des durées

Principe : on garde une donnée le temps nécessaire à sa finalité, pas plus ; chaque durée se règle par variable et se revoit une
fois par an (revue : décembre de chaque année, par l'éditeur). Décisions prises par l'éditeur (fondateur) le 17/12/2026 ;
**à faire valider par le conseil juridique** et à reprendre dans l'analyse d'impact (AIPD).

| Donnée | Durée | Raison | Décidé par |
|---|---|---|---|
| Blessures (disponibilité : zone, dates, statut ; ni gravité ni diagnostic) | 1 an après la fin de la saison où elles ont commencé (saison en cours + 1 an) | Donnée de santé : la durée la plus courte qui permet de repérer une récidive d'une saison à l'autre et de gérer la reprise. Raccourcie de 3 ans à 1 an. | Éditeur, 17/12/2026 |
| Noms, licences, motifs sur feuilles de match et direct ; notes, bilans, observations, plans de jeu, invitations | 5 saisons | Historique sportif d'un joueur (parcours, progression, confrontations) et préparation des matchs contre un adversaire connu ; au-delà, seuls les scores restent. | Éditeur, 17/12/2026 |
| Plans de jeu, saisies buts/passes, présents aux séances d'une équipe | 5 saisons | Même finalité sportive que ci-dessus. | Éditeur, 17/12/2026 |
| Rapports de scouting | 5 saisons | Une évaluation vieillit vite : au-delà, elle n'aide plus un recrutement et devient une donnée sur une personne sans finalité. | Éditeur, 17/12/2026 |
| Fiche joueur sans match, équipe ni blessure | anonymisée après 5 saisons | Une fiche sans activité n'a plus de finalité : on ne garde que des statistiques sans nom. | Éditeur, 17/12/2026 |
| Comptes du staff | désactivés après 12 mois sans connexion, supprimés 12 mois plus tard | Un compte inutilisé est un risque de sécurité ; le délai laisse un retour de saison (arrêt d'un éducateur). Jamais un administrateur. | Éditeur, 17/12/2026 |
| Sessions | 30 jours sans activité | Sécurité : limite la durée d'un jeton volé. | Éditeur |
| Journal d'audit (sans nom ni donnée de santé ; IP de connexion seulement) | 12 mois | Enquêter sur un incident récent et détecter les abus ; plus court que la durée de preuve habituelle, choix assumé pour limiter la conservation (adresses IP). À revoir si un litige impose de remonter plus loin. | Éditeur, 17/12/2026 |
| Marqueurs de suppression (empreintes HMAC, sans nom) | 5 ans après l'effacement (durée des feuilles de match, purge quotidienne) | Empêcher qu'une nouvelle importation de la même feuille ramène le nom d'une personne effacée ; sans nom ni licence lisible. | Éditeur, 17/12/2026 |
| Registre des demandes de droits | 3 ans après la clôture (purge quotidienne) | Prouver le respect des délais de réponse en cas de contrôle ; sans nom ni texte libre. | Éditeur, 17/12/2026 |
| Registre des violations | durée de l'activité + prescription | Obligation légale de tenir le registre (RGPD art. 33.5). | Obligation légale |
| Entraîneurs et arbitres cités sur les feuilles | tant que le service est utilisé | Données publiques des compétitions (nom, licence, fonction), non sensibles, diffusées par la fédération ; elles servent à préparer un match (arbitre désigné, cartons donnés). Exception à confirmer par le conseil ; une personne peut s'y opposer par la procédure des droits (à traiter à la main : l'outil d'effacement ne couvre que joueurs et comptes). | Éditeur (à confirmer par le conseil) |
| Invitations au direct (libellé) | 30 jours après leur expiration | Le lien ne sert plus après expiration ; le libellé (nom ou rôle de la personne qui saisit le match) non plus. | Éditeur, 17/12/2026 |
| Comptes administrateur | revue annuelle, jamais supprimés seuls | Un administrateur inactif est un risque de sécurité, mais supprimer le dernier couperait l'accès : décision humaine, comptage à chaque purge. | Éditeur, 17/12/2026 |
| Modèles de l'IA | conservés tant que le service est utilisé | Un modèle ne contient que des poids numériques (par critère, jamais par joueur) et des effectifs de dispositifs : pas de donnée personnelle. À revoir dès qu'un critère propre à un joueur ou un club entre dans le modèle, et lors du choix du modèle partagé ou propre au club (#93). | Éditeur, 17/12/2026 ; à rouvrir avec #93 |
| Entraînements de l'IA (mesures) | conservés tant que le service est utilisé | Pourcentages, nombres de feuilles, essais : pas de donnée personnelle. | Éditeur, 17/12/2026 |
| Entraînements de l'IA : listes nominatives (feuilles les moins bien prédites, joueurs difficiles à lire) | 90 jours, puis vidées par la purge | Elles citent des joueurs (mineurs compris) et ne servent qu'à comprendre un modèle récent. L'outil d'effacement d'un joueur ne les traite pas : elles disparaissent seules sous 90 jours. | Éditeur, 17/12/2026 |

## Droits des personnes

Écran réservé à l'administrateur (`/admin/droits`, API `features/droits`) : retrouver un joueur ou un compte (recherche en
`POST`, le nom ne va pas dans l'adresse), exporter ce que l'app sait de lui (JSON, `Cache-Control: no-store`), l'effacer après
un aperçu chiffré. Une opposition se traite comme un effacement. Export et effacement sont tracés au journal d'audit
(identifiants techniques seulement) ; dix exports en une heure lèvent l'alerte `alerte.exports_droits_massifs`.

- Un joueur : fiche anonymisée (même règle que la purge), blessures, notes et saisies supprimées, lignes de feuilles et
  événements anonymisés (un événement ne perd que le champ qui désigne la personne), présences et plans de jeu épurés. Une ligne
  de feuille de match est reconnue par licence ; sans licence, par club + nom + prénom (jamais si sa licence diffère de celle du
  joueur : homonyme). L'aperçu dit combien de lignes ne sont reconnues que par le nom : à vérifier avant de confirmer.
- L'export ne contient aucune donnée d'un tiers (nom de l'autre joueur d'un événement, motif) ni empreinte de mot de passe.
- Un compte : supprimé avec ses sessions, nom retiré de ses exercices ; jamais un administrateur.
- **Procédure** (à tenir hors de l'application) : vérifier l'identité du demandeur (un mineur de moins de 15 ans agit par son
  représentant légal), répondre sous un mois, supprimer le fichier d'export après transmission, garder la référence de la demande.
- **Liste de suppression** (`features/effacements`, table `effacements_joueurs`) : un effacement retient des **empreintes
  HMAC-SHA256** (licence ; club + nom + prénom ; nom écrit dans un événement, dans les deux ordres), jamais le nom ni la
  licence. Ce sont des données **pseudonymisées** : qui détient la clé peut tester si un nom a été effacé. La clé est
  `ERASURE_HASH_KEY`, propre au serveur et **obligatoire en production** (32 caractères au moins, sinon l'API refuse de démarrer ;
  hors production, repli sur `JWT_SECRET` puis sur une valeur de développement) : sans elle, une liste de noms ne permet pas de
  retrouver une personne effacée. La sauvegarder avec les autres secrets : la perdre ou la changer fait perdre la protection. À l'écriture d'une feuille (création ou mise à jour d'un match, donc l'importation FMI), les
  lignes qui désignent une personne effacée sont neutralisées comme l'effacement l'a fait (« Anonyme », sans prénom ni licence ;
  un événement ne perd que le champ qui la désigne), et une trace sans nom (`droits.reimport_neutralise`) compte ce qui a été retiré.
  Même règle d'homonymes qu'à l'effacement : une licence différente n'est jamais touchée ; une personne effacée sans licence est
  reconnue à son nom dans son club seulement. Les marqueurs sont gardés 5 ans (durée des feuilles de match) puis purgés. Ne jamais
  changer `ERASURE_HASH_KEY` après coup : les marqueurs existants ne seraient plus reconnus. Limites : un joueur sans club ni
  licence ne laisse aucun marqueur (le bilan indique 0) ; le marquage n'est pas transactionnel avec une importation en cours
  (une importation lancée à la seconde de l'effacement peut réécrire le nom, la suivante le neutralise).
- **Tables couvertes (#104)** : l'export, l'aperçu et l'effacement d'un joueur couvrent aussi :
  - les **anciens clubs** : les lignes de feuilles portant sa licence sont prises dans tous les matchs ; dans un ancien club, ses
    lignes sans licence et ses événements ne sont cherchés par le nom que dans les matchs où sa licence figure (jamais un homonyme
    d'une autre saison, l'effacement étant irréversible) ; un marqueur de suppression est posé par club ;
  - les **textes libres** qui le citent par son nom complet (« Prénom NOM » ou « NOM Prénom », casse et accents ignorés, mots
    entiers) : bilans d'après-match (`positifs`, `aTravailler`, `bilan`), observations sur l'adversaire, rapports de scouting
    (commentaires, capitaine, suspendus, joueurs clés, forces, faiblesses, résultats, dernier onze). L'effacement remplace le nom par
    « Anonyme » (un capitaine devenu « Anonyme » est vidé, une entrée de liste qui n'est plus que « Anonyme » disparaît) ; l'export
    donne seulement l'endroit (table, identifiant, champs), car un texte peut citer d'autres personnes : le texte se communique sur
    demande, après relecture.
  - Un **compte** : l'export liste ce qu'il a écrit (bilans, observations, notes de joueurs, événements du direct, comptes créés,
    rapports de scouting signés de son nom) sans le contenu ; l'effacement retire sa signature (`auteurId`, `createdById`, nom dans le
    rapport de scouting, cherché dans les rapports de SON club seulement) et laisse le contenu au club.
- **Exceptions justifiées** : un nom de famille seul dans un texte libre n'est pas retiré (trop de faux positifs, il ressemble à
  d'autres mots et d'autres personnes), ni les formes abrégées (« J. Dupont », initiales) ; espaces multiples ou insécables et
  lettres comme « ø » ou « ł » sont reconnus ; les notes de joueurs (`commentaire`) qui citent un autre joueur sont gardées (écrites par un
  club pour son effectif, supprimées avec leur joueur) ; une fiche saisie à la main (sans feuille de match) sous le même nom est une
  nouvelle fiche, à effacer à son tour ; l'export d'un joueur sans club ni licence est vide. Le journal d'audit est gardé 12 mois :
  décision et raison au tableau des durées.

## Corriger et contester

- **Registre des demandes** (`features/demandes-droits`, `/admin/droits`) : chaque demande d'une personne (accès, rectification,
  effacement, opposition, contestation d'un calcul), reçue par e-mail, est enregistrée par l'administrateur avec une
  **référence** (`DR-2026-0007`), un type, un objet, une **échéance à 30 jours**, un statut (reçue, en cours, traitée, refusée)
  et sa date de clôture. Vocabulaire fermé : ni nom, ni texte libre ; la personne est retrouvée par la référence qu'on lui a donnée.
  Une demande en retard est signalée en rouge. Une demande close ne se rouvre pas.
- **Signaler une erreur** : tout compte du staff peut signaler une erreur sur une fiche joueur (bouton « Signaler une erreur »,
  une catégorie à choisir). Utile pour les données issues des feuilles de match, que le club ne possède pas : l'administrateur
  vérifie, corrige à la source ou répond, puis clôt.
- **Corrections par le club** : les faits que le club possède (fiche saisie, blessures, présences, notes) se corrigent directement
  dans l'application, avec les droits habituels du compte.
- **Contester un score ou une prédiction** : la personne écrit au contact RGPD (page « Joueurs et parents ») ; l'administrateur
  enregistre une demande de type « contestation », un humain réexamine avec le staff concerné et répond **sous un mois**
  (prolongeable de deux mois si la demande est complexe, la personne étant prévenue dans le mois). Aucun calcul ne décide seul.
- **Traces** : création, signalement et changement de statut vont au journal d'audit (`demande_droit.*`), avec la référence et le
  statut, jamais de nom. Le registre lui-même est conservé 3 ans après la clôture (preuve du respect des délais), puis supprimé par
  la purge quotidienne ; la signature du signalement (`signale_par`) est retirée quand son compte est supprimé, par la purge ou par
  l'effacement demandé (`/admin/droits`).

## Profilage et décisions automatisées

Position : l'application fait du **profilage** à but sportif (indicateurs calculés sur des personnes) mais ne prend **aucune décision
automatisée** au sens de l'article 22 du RGPD et de l'article 47 de la loi Informatique et Libertés : aucun calcul ne sélectionne,
n'exclut, ne classe ni ne sanctionne seul ; il n'existe aucune action déclenchée sans une personne du staff.

| Écran | Indicateur | Libellé et garde-fou |
|---|---|---|
| Fiche joueur, effectif, classement | fatigue, ACWR, note indicative, indice de discipline | pastille « Estimation », bouton « i » (méthode, limites) ; note et discipline réservées au club du joueur |
| Rapport d'équipe | danger, chaos, joueurs clés, « joueurs associés à moins de points » | bouton « i » ; le dernier (jugement négatif nommé) est masqué aux autres clubs, texte : corrélation, pas un jugement sur le joueur |
| Rapport pré-match | onze probable, système probable, projection du résultat, « charge la plus élevée » | pastille « Estimation », mention « aide à la décision, non contraignante », la décision de repos revient au staff |
| Analyse de jeu | xG, buts moins xG | légende « estimations, pas des vérités », bouton « i » |
| Comparateur | rang parmi les joueurs du poste | légende et bouton « i » ; moins de 15 ans exclus pour les autres clubs |
| Page IA | modèle de prédiction | choix humain d'activer ou non le modèle, retour au moteur à règles à tout moment |

- Les termes qui présentaient un jugement ou un ordre ont été retirés (« maillons faibles », « à traiter en priorité », « joueurs à
  ménager »).
- **Conditions d'utilisation** (version 2026-12-18, ré-acceptation demandée) : le club s'engage à ne pas fonder sur ces estimations,
  seules, une décision à effet important pour un joueur, et à ne pas les utiliser de façon discriminatoire. À reprendre dans le
  contrat avec les clubs.
- **À reporter dans l'AIPD** (voir #113) : cette position, la liste des écrans ci-dessus, l'absence de décision automatisée et
  l'engagement contractuel.
- Réexaminer cette liste à chaque nouvel indicateur : un indicateur calculé sur un joueur doit avoir une entrée dans le registre
  `features/transparence/lib/scores.ts` et une mention d'aide à la décision.

## 10. Pages et mentions

- Pages publiques `/confidentialite`, `/mentions-legales`, `/cgu`, liées depuis l'écran de connexion et le pied de page
  de l'application. L'identité de l'éditeur et le contact viennent des variables `LEGAL_*` du front (voir `.env.example`) ;
  tant qu'elles sont vides, la page affiche « à compléter ». **Reste à décider par l'exploitant** : base légale des données de
  santé, garanties de transfert des hébergeurs (les durées de conservation sont dans la section dédiée).
- Mention « aide à la décision, non contraignante » sur le onze et le système probables, la projection et la fatigue.
- Aucun cookie non essentiel, aucune mesure d'audience ni pixel.

## 12. Tests et CI

Jest (SQLite et Postgres), Vitest, pytest du parseur, Playwright (SQLite et Postgres), garde-fous (fichiers de données,
gitleaks, `npm audit`), lint. Tests dédiés : isolation entre clubs, données médicales absentes ailleurs que sur
`/blessures`, journaux sans données personnelles, sessions (rotation, rejeu, révocation, verrouillage), journal d'audit.
