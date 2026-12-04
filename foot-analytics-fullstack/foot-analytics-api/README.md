# Foot Analytics — API (NestJS)

Backend REST pour la plateforme **Foot Analytics**. Il expose tout le CRUD
consomme par le front Next.js (effectif, matchs, entrainements, blessures,
scouting, classement) et un endpoint d'**import de feuilles de match FMI**
qui execute le parseur Python `parse_fmi.py`.

## Stack

- **NestJS 11** + **TypeORM 0.3**
- Base **SQLite (sql.js / WASM)** par defaut — *zero configuration, aucune
  compilation native* — ou **PostgreSQL / Supabase** en production
- Validation des entrees via **class-validator**
- Import FMI : appel du script **Python `parser/parse_fmi.py`** (pdfplumber)

## Demarrage rapide

```bash
cd foot-analytics-api
npm install
cp .env.example .env          # facultatif : valeurs par defaut OK
npm run start:dev
```

L'API demarre sur `http://localhost:4000/api` et **peuple automatiquement** la
base au premier lancement avec les donnees reelles (12 clubs, 57 joueurs,
le match Neuville–Meys parse depuis la vraie FMI, le rapport scouting, etc.).

Pour l'import FMI, installer aussi les dependances Python du parseur :

```bash
pip install -r parser/requirements.txt
```

## Configuration (.env)

| Variable | Defaut | Role |
|---|---|---|
| `PORT` | `4000` | Port d'ecoute |
| `CORS_ORIGIN` | `http://localhost:3000` (aucune en production) | Origines autorisees ; le navigateur passe par le serveur Next (BFF), l'API n'en a normalement pas besoin |
| `JWT_SECRET` | secret de dev | **Obligatoire en production** (32 caracteres min., `openssl rand -hex 32`) |
| `ADMIN_INITIAL_PASSWORD` | aleatoire | Base vide : mot de passe a usage unique du compte `AADMIN` (sinon tire au hasard et affiche une fois) |
| `BFF_SECRET` | — | **Obligatoire en production** (l'API refuse de demarrer sinon ; `openssl rand -hex 32`). Meme valeur que `BFF_SECRET` du front : l'API croit l'adresse IP transmise par le BFF (limites de connexion) |
| `TRUST_PROXY` | — | Nombre de proxys devant l'API (Render : `1`) ; requis seulement derriere un proxy |
| `SESSION_JOURS` | `30` | Duree de vie glissante d'une session (jeton de rafraichissement) |
| `INACTIVITE_MOIS` | `12` | Comptes educateur/referent desactives apres ce delai sans connexion |
| `AUDIT_RETENTION_MOIS` | `12` | Conservation du journal d'audit |
| `ALERTE_WEBHOOK_URL` | — | Webhook (Slack, Discord...) prevenu des alertes du journal d'audit |
| `LIMITE_REQUETES_MINUTE` | `300` | Requetes par minute et par compte (anti-extraction) |
| `LIMITE_CONNEXIONS_MINUTE` / `LIMITE_CONNEXIONS_LOGIN` | `10` / `10` | Tentatives de connexion par minute et par IP / par quart d'heure et par login |
| `ENTRETIEN_AUTO` | actif | `false` : pas d'entretien quotidien (comptes inactifs, purges) |
| `DB_TYPE` | `sqlite` | `sqlite` (sql.js) ou `postgres` |
| `SQLITE_PATH` | `foot-analytics.sqlite` | Fichier SQLite |
| `DATABASE_URL` | — | Connexion Postgres/Supabase si `DB_TYPE=postgres` (voir ci-dessous) |
| `DB_SSL` | `require` (`off` en local) | `off` ; `require` (chiffre et verifie le certificat, `DB_SSL_CA` facultatif) ; `verify` (idem, `DB_SSL_CA` obligatoire) ; `require-insecure` (sans verification, refuse si `NODE_ENV=production`) |
| `DB_SSL_CA` | — | Certificat de l'autorite (PEM, ou chemin du fichier) ; obligatoire pour `verify`, utilise aussi par `require` |
| `DB_POOL_MAX` | `10` | Taille du pool de connexions Postgres |
| `DB_MIGRATIONS_RUN` | `true` | `false` : ne pas appliquer les migrations au demarrage (Postgres) |
| `SEED_FORCE` | — | `true` autorise le peuplement de demo a vider une base Postgres (a eviter) |
| `PYTHON_BIN` | `python3` | Binaire Python pour le parseur |
| `FMI_PARSER_PATH` | `parser/parse_fmi.py` | Script de parsing |
| `AUTO_SEED` | `true` (SQLite) · `false` (Postgres) | Peuple la base de demo si elle est vide au demarrage |
| `IA_PLANIFICATEUR` | `on` en production, `off` sinon | `on` / `off` : le reentrainement automatique de l'IA (chaque mercredi a 5 h, voir « IA ») tourne-t-il sur ce serveur ? Jamais pendant les tests |
| `LOG_LEVEL` | `log` | `fatal`, `error`, `warn`, `log`, `debug`, `verbose` : `debug` active les traces de diagnostic (clone de saison, effectif, attache) |

### Passer sur Supabase / Postgres

Supabase ne sert ici que de **Postgres heberge** : l'authentification (JWT + bcrypt), les droits et l'import FMI
restent dans cette API.

1. **Projet** : creer le projet dans une region UE (Paris ou Francfort) : la base contient des blessures
   (donnees de sante) et des joueurs mineurs.
2. **Connexion** : bouton *Connect* du projet (ou *Project Settings > Database*), puis la chaine **Session pooler**
   (port `5432`) ou la connexion directe. Pas le *Transaction pooler* (`6543`) : migrations et transactions
   supposent une session stable.

   ```env
   DB_TYPE=postgres
   DATABASE_URL=postgresql://postgres.<ref>:<mot-de-passe>@aws-0-<region>.pooler.supabase.com:5432/postgres
   ```

   Un mot de passe contenant `@`, `#` ou `/` doit etre encode (`%40`, `%23`, `%2F`).
3. **SSL** : par defaut (hote non local, `DB_SSL` absent), la connexion est chiffree et le certificat du serveur est
   **verifie** (`require`), avec les autorites du systeme ou `DB_SSL_CA` si elle est definie. Pour une autorite privee,
   telecharger le certificat (*Project Settings > Database > SSL configuration*) et regler
   `DB_SSL_CA=/chemin/prod-ca.crt` (`DB_SSL=verify` rend ce certificat obligatoire).
   `DB_SSL=require-insecure` desactive la verification (ancien comportement de `require`) : il est reserve au
   developpement et l'API refuse de demarrer avec en `NODE_ENV=production`.

   **Migration** : avant ce changement, `require` ne verifiait pas le certificat. Un deploiement avec un certificat
   auto-signe ou une autorite privee doit maintenant definir `DB_SSL_CA` ou, hors production uniquement,
   `DB_SSL=require-insecure`.
4. **Schema** : il evolue par **migrations** (`src/database/migrations`), appliquees au demarrage ; jamais de `synchronize`
   sur Postgres.
5. **Donnees** : copier un fichier SQLite existant vers la base (applique les migrations, puis copie tout dans une
   transaction ; refuse une cible non vide, `--ecraser` pour la vider d'abord). Le fichier SQLite n'est jamais modifie.

   ```bash
   DATABASE_URL=... npm run db:copier -- --sqlite foot-analytics.sqlite
   ```
6. **Securite** : Supabase expose par defaut une API REST sur toutes les tables, avec une cle `anon` publique. La
   migration `VerrouillerApiDonnees` active la RLS sans politique sur chaque table et retire les privileges de
   `anon` / `authenticated`, tables futures comprises (`migrations.pg.spec.ts` echoue si une table reste ouverte).
   L'API Nest se connecte avec le role proprietaire, que la RLS ne bloque pas. Par precaution, desactiver aussi la
   *Data API* du projet (*Project Settings*), inutilisee ici.
7. **Peuplement de demo** : jamais automatique sur Postgres, et `npm run seed` / `POST /seed/reset` y sont refuses
   (ils videraient toutes les tables).
8. **Sauvegardes** : l'offre gratuite n'en fait pas de maniere fiable et met le projet en pause apres une semaine
   d'inactivite ; pour de vraies donnees, prendre une offre avec sauvegardes quotidiennes, et verifier une restauration.

### Documentation de l'API (OpenAPI)

`npm run openapi:generate` ecrit `openapi.json` (contrat, ne jamais l'editer a la main) ; `npm run openapi:check` verifie qu'il est a jour.
Swagger UI (`/api/docs`) et le JSON (`/api/docs-json`) ne sont servis que si `ENABLE_API_DOCS=true` ET `NODE_ENV` n'est pas `production` :
usage de developpement uniquement, jamais en production (404).

### Migrations

```bash
npm run migration:show                                   # etat (DATABASE_URL)
npm run migration:run                                    # applique celles qui manquent
npm run migration:revert                                 # annule la derniere
npm run migration:generate -- src/database/migrations/NomClair    # apres avoir modifie une entite
```

`migration:generate` compare les entites a la base visee : elle doit etre a jour des migrations existantes
(`migration:run` sur un Postgres local vide d'abord). Relire le fichier genere, retirer tout `"public".` en dur, et
**activer la RLS** sur toute nouvelle table (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`, comme dans
`VerrouillerApiDonnees`) : le test de migrations le verifie.

### Postgres local (docker compose)

`docker-compose.yml` lance un Postgres 16 (meme version mineure que la CI), lie a `127.0.0.1:5432` (`POSTGRES_PORT=5433`
pour changer de port), identifiants locaux `postgres` / `postgres`. A la creation du volume il cree les bases `foot_dev`
et `foot_test`, et le role `foot_app` (sans DDL) depuis `sql/role-application.sql`.

```bash
docker compose up -d --wait                # demarrer (attend le healthcheck)

# migrations avec le role proprietaire (foot_app ne peut pas migrer)
export DB_TYPE=postgres DB_SSL=off DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/foot_dev
npm run migration:run
# politique RLS de foot_app sur les nouvelles tables (idempotent, a relancer apres chaque migration qui cree une table)
docker compose exec -T postgres psql -U postgres -d foot_dev -f /docker-entrypoint-initdb.d/20-role-application.sql

npm run start:dev                          # API sur ce Postgres (AUTO_SEED=false : npm run seed est refuse sur Postgres)
# pour tester avec le role a droits minimaux : DATABASE_URL=postgres://foot_app:CHANGER_MOI@127.0.0.1:5432/foot_dev DB_MIGRATIONS_RUN=false

TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/foot_test npx jest   # tests sur Postgres

docker compose down                        # arreter (donnees conservees)
docker compose down -v                     # reinitialiser : supprime le volume (bases, role, donnees)
```

### Tests sur Postgres

La suite Jest tourne par defaut sur SQLite (en memoire). Avec `TEST_DATABASE_URL`, la meme suite tourne sur
Postgres (un schema par test, supprime ensuite) et les tests de migrations, de verrouillage RLS et de copie
SQLite -> Postgres s'activent :

```bash
docker run -d -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=foot_test -p 5432:5432 postgres:16
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/foot_test npx jest
```

Ne jamais viser une base Supabase : les tests refusent un hote `supabase.co` / `supabase.com`. La CI lance les deux
variantes, ainsi que le parcours Playwright sur SQLite puis sur Postgres.

## Endpoints

Toutes les routes sont prefixees par `/api`.

### Clubs
- `GET    /clubs` · `GET /clubs/:id`
- `POST   /clubs` · `PATCH /clubs/:id` · `DELETE /clubs/:id`

### Equipes
- `GET    /equipes?clubId=` · `GET /equipes/:id`
- `POST   /equipes` · `PATCH /equipes/:id` · `DELETE /equipes/:id`
- Une nouvelle saison reprend les equipes de la precedente (clones sans joueurs).
  Des que la 1re feuille de la nouvelle poule est importee, le clone provisoire
  (meme niveau : categorie + division) est **fusionne** dans la vraie equipe,
  joueurs, seances et saisies comprises ; au demarrage l'API reconcilie aussi les
  donnees existantes (`AUTO_RECONCILE=false` pour desactiver).

### Joueurs (effectif)
- `GET    /joueurs?clubId=&poste=` · `GET /joueurs/:id`
- `POST   /joueurs` · `PATCH /joueurs/:id` · `DELETE /joueurs/:id`
- **Stats par equipe et par saison** (jamais les compteurs globaux du joueur) :
  - `GET /joueurs/effectif?equipeId=` : effectif d'une equipe, stats sur ses seuls matchs ;
  - `GET /joueurs/championnat?equipeId=` : joueurs de la poule (meme saison + competition + poule) ;
  - `GET /joueurs/:id/historique` : une entree par saison (`totaux`, `saisonActive`) avec une ligne par equipe
    (matchs, minutes, buts, passes, cartons, numeros portes) ;
  - `GET /joueurs/:id/matchs?saisonId=&limite=` : derniers matchs joues, avec la feuille personnelle ;
  - `PUT /joueurs/:id/stats-equipe/:equipeId` `{ buts?, passesDecisives? }` : saisie manuelle pour CETTE equipe
    (les FMI n'ont pas toujours les buteurs) ; `null` efface et revient au calcul depuis les feuilles.
- **Recherche avancee** (scouting, recrutement ; `features/joueurs/recherche-avancee.ts`, fonctions pures) :
  - `POST /joueurs/recherche-avancee` `{ saisonId, categorie?, division?, clubId?, postes?, minMatchs?, situationSaisonId?,
    situation? }` : les joueurs qui ont joue la saison `saisonId` (titulaire ou entre en jeu) dans cette categorie / division /
    ce club, a ces postes (fiche, sinon numero le plus porte), et leur situation la saison `situationSaisonId` :
    `sans_club` (aucune feuille ni effectif cette saison dans la base), `meme_club`, `autre_club`, `indifferent`.
    Rend `{ total, resultats }` (100 au plus, les plus utilises d'abord) : nom, poste, club et equipes de la periode,
    matchs, titularisations, minutes, buts, situation. Que des donnees de championnat ; saisons fermees au compte : `404` ;
    chaque recherche est tracee (`joueur.recherche_avancee`, criteres et nombre de resultats) et 40 en 10 minutes levent
    une alerte ;
  - `GET /joueurs/recherche-avancee/options` : saisons ouvertes au compte, niveaux (categorie, division) de chacune,
    saisons proposees par defaut (la precedente et l'actuelle).

### Calendrier FFF (matchs a venir d'une equipe)
Le fichier `.ics` public que myFFF propose pour « ajouter les matchs au calendrier » (`media.fff.fr/calendars/AAAA/eq/xxx.ics`)
alimente les matchs a venir (`features/calendrier-fff/`) :
- `PUT  /calendrier-fff/equipes/:id/adresse` `{ url }` : enregistre l'adresse (`media.fff.fr/...`, `webcal://...`), `null` l'efface.
  Seul un calendrier d'equipe de `media.fff.fr` est accepte (HTTPS, aucun port ni identifiant, chemin `/calendars/AAAA/eq/*.ics`) :
  le serveur ne telecharge jamais autre chose (pas de redirection suivie, 15 s, 1 Mo) ;
- `POST /calendrier-fff/equipes/:id/synchroniser` : telecharge et synchronise ; `POST .../importer` (champ `file`) : meme
  traitement pour un fichier depose a la main, sans aucun telechargement. Les deux rendent un rapport (crees, modifies, disparus,
  passes, deja joues, avertissements) ;
- une tache quotidienne (5 min apres le demarrage, puis toutes les 24 h ; coupee par `ENTRETIEN_AUTO=false`) synchronise chaque
  equipe qui a une adresse, pour la saison actuelle et les suivantes.

Regles de la synchronisation : un match a venir inconnu est cree « prevu » (rattache a l'equipe, `idFff` = identifiant FFF) ; la
feuille de match importee plus tard le complete (rapprochement `matchs/programme.ts`) ; un match deja relie n'est mis a jour que si
la ligue l'a modifie depuis la derniere synchronisation (`DTSTAMP`), donc une retouche manuelle tient ; un match programme a la main
(meme sens, 14 jours) est repris, jamais celui d'une autre equipe du club ; un match qui a deja sa feuille ou son score n'est
jamais modifie ; les matchs passes ne sont pas crees (sans score ils fausseraient classement et statistiques) ; un match
qui disparait du calendrier est **signale** (`calendrierDisparu`), jamais supprime. Refus : calendrier d'une autre saison que celle
de l'equipe, ou sans aucun match en commun avec celui deja synchronise (probablement une autre equipe). Les adversaires sont
retrouves par leur nom complet (lu dans l'adresse de la fiche match) avec la meme normalisation que l'import FMI
(`clubs/nom-club.ts`), pour ne pas creer le meme club en double.

### Matchs (avec compositions + evenements imbriques)
- `GET    /matchs?clubId=` · `GET /matchs/:id`. La liste porte `modifiable` (le compte peut-il modifier ou supprimer ce match ?),
  le detail porte `droits: { modifier, dispositifs }` : le front ne propose pas ce que l'API refuserait
- `POST   /matchs` · `PATCH /matchs/:id` · `DELETE /matchs/:id` : un des deux clubs du match est le mien (et l'equipe de mon cote m'est attribuee)
- `PATCH  /matchs/:id/dispositifs` `{ formationDom?, formationExt? }` (`""` efface) : le **systeme de jeu**, saisi par le staff
  (la FMI n'en contient aucun). Plus ouvert que la modification : on releve aussi les systemes des matchs des adversaires (c'est
  ce qui alimente la prediction de leur systeme). Tout compte peut **renseigner un dispositif encore vide** sur un match d'une
  saison qui lui est ouverte ; **corriger ou effacer un dispositif deja saisi** est reserve a ceux qui gerent le match (un des
  deux clubs, l'equipe attribuee) et a l'administrateur. Un refus dit pourquoi (`403` « Le dispositif de l'equipe visiteuse est
  deja renseigne (3-5-2) : ... »), jamais un `403` muet ; un dispositif invalide est `400`. Rien d'autre que les dispositifs
  ne passe par cette route

### Entrainements (la charge `duree x intensite / 10` est calculee serveur)
- `GET    /entrainements?equipeId=` · `GET /entrainements/:id`
- `POST   /entrainements` · `PATCH /entrainements/:id` · `DELETE /entrainements/:id`

### Maintenance (admin)
- `POST   /arbitres/maintenance/delegues` — supprime les liens d'arbitre de role
  `autre` et les arbitres qui n'en ont pas d'autre : ce sont les delegues de
  rencontre enregistres a tort par les anciens imports FMI. **Simulation par
  defaut** ; `?appliquer=true` pour supprimer, puis `POST /derivation/rebuild`.

### Blessures
- `GET    /blessures?joueurId=` · `GET /blessures/:id`
- `POST   /blessures` · `PATCH /blessures/:id` · `DELETE /blessures/:id`

### Scouting
- `GET    /scouting?clubId=&saisonId=` · `GET /scouting/club/:clubId?saisonId=` · `GET /scouting/:id`
  (avec `saisonId`, seuls les rapports dates dans la saison : du 1er juillet au 30 juin)
- `POST   /scouting` · `PATCH /scouting/:id` · `DELETE /scouting/:id`

### Classement / Stats
- `GET    /classement` : un classement par (saison, competition, poule), calcule par `features/classement/calcul-classement.ts` :
  3 points la victoire, 1 le nul ; seuls les matchs **joues** comptent, pas les coupes ; a egalite de points, le **depart FFF**
  (confrontations directes : points puis difference de buts, puis difference generale, buts marques, buts marques puis encaisses
  a l'exterieur) ; forme = 5 derniers resultats dans l'ordre des dates. Recalcule au demarrage, apres chaque import FMI et apres
  chaque creation / modification / suppression de match.
- `GET    /stats/bilan/:clubId?equipeId=&saisonId=` (sans parametre : toutes equipes et saisons melangees)
- `GET    /analyse/club/:clubId?equipeId=&saisonId=` : rapport d'analyse d'equipe, meme perimetre
- `GET    /analyse/club/:clubId/situation?equipeId=&saisonId=` : dispositif joue (`systeme.prediction` : d'apres les seuls
  matchs dont le staff a renseigne le dispositif, jamais une valeur par defaut ; `systeme.probable` : fusionne avec ce que
  disent les numeros de maillot) et dernier onze (feuille du dernier match joue)
- `GET    /analyse/prematch?equipeId=&adversaireId=&matchId=` : rapport pre-match (aussi : bilan de saison, derniers matchs,
  buteurs, systeme probable et onze probable de l'adversaire)
- `GET    /analyse/prematch/pages` : les 15 pages du rapport PowerPoint (`id`, `titre`, `contenu`, `groupe`), dans l'ordre du
  dossier, pour proposer le choix. `groupe` : `modele` (les 7 pages du modele du staff) ou `analyse` (8 pages ajoutees, au
  meme style, pour les statistiques que le modele n'a pas la place d'accueillir)
- `GET    /analyse/prematch/export?equipeId=&adversaireId=&matchId=&pages=` : le rapport d'avant-match **en PowerPoint**
  (`.pptx`, au format du modele `src/features/analyse/modele/rapport-avant-match.pptx`). `pages` : liste separee par des
  virgules parmi `couverture, match, saison, comparatif, forme, forces, pistes, dispositif, systeme, onze, polyvalence,
  joueurs, face, ambiance, cles` (toutes par defaut, toujours dans cet ordre ; une page inconnue ou aucune page : `400`).
  Memes regles d'acces que le rapport. Une information inconnue (heure de convocation, surface du terrain, style de
  jeu...) donne un **champ vide** a completer dans PowerPoint, jamais une valeur inventee.

### Rapport PowerPoint : le modele du staff, plus les pages d'analyse
Les 7 pages du modele (couverture, match, saison, forces, dispositif, ambiance, cles) gardent sa mise en page : le fichier
est le modele lui-meme, dont on remplit les formes. Le rapport pre-match sait toutefois bien plus que ces pages ne
peuvent en porter ; **rien n'est retire de la presentation** : les statistiques sans place dans le modele ont leur propre
page, construite dans le meme style (palette, Arial, cartes arrondies, rond d'en-tete et pied de page du modele) :

| Page | Contenu |
|---|---|
| `comparatif` | tableau chiffre nous / eux (classement, points, buts, domicile / exterieur, dynamique, serie) + projection du resultat (victoire / nul / defaite, score probable, buts attendus) |
| `forme` | forme des deux equipes, leurs 5 derniers matchs, constats chiffres (dynamique, domicile / exterieur, matchs serres, fin de match) |
| `pistes` | toutes les pistes pour le match (atout / vigilance / info, importance), en entier |
| `systeme` | systeme probable, confiance, alternatives et **tous les indices** tires des numeros de maillot |
| `onze` | onze probable poste par poste (numero, joueur, titularisations, autres joueurs au meme numero) |
| `polyvalence` | joueurs qui changent de numero (donc de poste), numeros portes et postes |
| `joueurs` | danger, stabilite du onze, fatigue, changements, joueurs cles (impact en points par match), buteurs, sanctions et discipline |
| `face` | face-a-face (bilan, rencontres) et arbitre (profil, cartons, motifs) |

Sur les pages du modele, rien n'est coupe non plus : forces, faiblesses et trois cles s'ecrivent en entier, la police
s'adaptant a la place (jamais sous 9 pt ; au-dela, le texte est abrege sur la page du modele mais reste complet sur la
page `pistes`). Les textes ecrits par l'application (en-tetes, libelles) portent leurs accents ; les phrases calculees par
l'API (pistes, constats, indices) restent en ASCII comme le reste de l'API.

Code : `pptx-xml.ts` (operations OOXML sur l'archive : formes, texte, cellules, ajout / retrait / ordre des diapositives),
`pptx-formes.ts` (constructeurs de formes au style du modele), `rapport-pptx-analyse.ts` (contenu des pages d'analyse, pur),
`rapport-pptx-pages.ts` (mise en page des 8 pages), `rapport-pptx-contenu.ts` (contenu des 15 pages) et `rapport-pptx.ts`
(assemblage : pages au choix, pieds de page renumerotes).

### Compo et systeme probables : les numeros de maillot
La FMI ne donne pas le dispositif, mais les numeros portent une information (convention du staff : 1 gardien, 2 DD, 3 DG,
4 DCD, 5 DCG, 6 MDC, 7 AG, 8 MC, 9 BU, 10 MO, 11 AD ; `features/matchs/numeros-postes.ts`). `features/analyse/compo-numeros.ts`
en tire :
- le **onze probable par poste** : un joueur par numero d'apres les 10 dernieres feuilles (les recentes pesent plus) ;
- le **systeme**, d'apres les **changements de numero** d'un joueur : un 2 qui devient 4 (DD vers DC) dit une defense a 4, un
  attaquant tantot 9 tantot 10 dit deux attaquants, un 9 qui alterne avec un 7 ou un 11 trois attaquants... (table `REGLES`).
  Des numeros stables (1 a 11 dans 96 % des feuilles) donnent les postes mais pas le systeme. Un changement vu une fois
  (remplacement d'urgence) pese moitie moins qu'un changement qui se repete, les recents pesent plus. Sur les feuilles
  reelles les numeros bougent beaucoup et se contredisent souvent : **un systeme n'est retenu que si les preuves sont
  suffisantes et si le premier devance nettement le suivant** ; sinon seules ressortent les lignes nettes (« defense a 4 »,
  « deux attaquants ») et les indices. Chaque estimation cite ses indices, sa confiance est plafonnee a 70 %, et si les
  numeros sont ceux de la saison (hors 1-11) rien n'est deduit.

`features/analyse/systeme-probable.ts` les fusionne avec les dispositifs saisis (le staff prime, les numeros confirment,
completent ou contredisent) ; `disposition-onze.ts` dit ou se placent les numeros dans chaque dispositif.

### IA : entrainer un modele de prediction des compos (administrateur)
Le moteur a regles ci-dessus a des reglages fixes. L'**IA** (`features/ia/`) apprend les siens en **rejouant toutes les feuilles
de match de la base dans l'ordre des dates**, comme si elle avait ete utilisee en direct pendant toute la periode :

1. les feuilles sont triees par date et regroupees **par semaine** (un week-end de championnat = une etape) ; chaque match
   donne deux feuilles d'equipe, et une equipe garde son identite d'une saison a l'autre (club + categorie, et division
   quand un club aligne plusieurs equipes : la poule change d'une saison a l'autre) ;
2. etape apres etape, l'IA **predit les onze de toutes les rencontres de la semaine** avec ce qu'elle sait (les feuilles
   strictement anterieures de l'equipe) et ce qu'elle a appris (les semaines strictement anterieures), **compare a la
   realite, note ses erreurs**, decouvre la semaine, puis **reajuste ses poids** sur tout ce qu'elle a vu ;
3. aucune fuite d'information : changer l'avenir ne change rien au passe (test dedie). Le score final est celui qu'aurait eu
   le modele s'il avait ete utilise en direct.

Le modele (`ia-modele.ts`) est fait de trois petits modeles lineaires, regularises vers les reglages du moteur a regles
(avec peu de donnees il reste proche de l'heuristique, avec beaucoup les donnees l'emportent) et ajustes par la methode de
Newton amortie (`ia-maths.ts`, sans dependance ni alea : deux entrainements identiques donnent le meme resultat) :
- **titularisation** : la probabilite qu'un joueur connu de l'equipe commence le prochain match (regression logistique sur
  15 indices : taux de titularisation recent, dernier match, banc, absences, titulaire habituel d'un poste...). Le onze
  predit est celui des 11 plus probables, avec un seul gardien ;
- **numeros** : quel numero (donc quel poste) chaque titulaire porte (logit conditionnel, puis assignation optimale) ;
- **dispositif** : appris seulement sur les matchs dont le staff a **saisi** le dispositif (jamais le couple invente par
  l'ancien import), parmi les dispositifs courants et ceux de l'equipe.

Il est toujours compare, **sur les memes matchs**, a trois methodes simples : le meme onze que le dernier match, le moteur a
regles actuel et les 11 joueurs les plus souvent titulaires. Metriques : part des 11 titulaires predits, part des 11 couples
(numero, joueur) exacts, onzes parfaits, perte logarithmique et calibration des probabilites, joueurs jamais vus (nouveaux,
imprevisibles), pires compositions et joueurs les plus difficiles a lire. Les reglages (longueur de l'historique, prudence,
oubli) sont choisis en essayant 8 combinaisons en mode leger puis en rejouant la gagnante en entier.

L'entrainement est un **job en arriere-plan** (un seul a la fois, progression interrogeable, annulable ; un redemarrage du
serveur le marque interrompu des qu'il ne donne plus signe de vie depuis 3 minutes, ce qui laisse un autre serveur faire tourner
le sien). Tout est range dans `ia_entrainements` (resultat complet) et `ia_modeles` (poids, un seul actif). **Activer** un modele
fait predire par lui la compo probable des rapports (`compoProbableSource: "modele"`, probabilite par joueur) et, si son modele de
dispositif est retenu (voir plus bas), le systeme probable ; sans modele actif, ou apres desactivation, c'est le moteur a regles.

#### Reentrainement automatique, chaque mercredi
Chaque **mercredi a 5 h (heure de Paris)**, l'IA se reentraine sur toutes les feuilles de la base (`ia-planning.ts`,
`ia-planificateur.ts`) : un controle toutes les 10 minutes, une fois par semaine au plus. Si le serveur etait eteint le mercredi,
l'entrainement est fait des qu'il redemarre ; un entrainement automatique interrompu par un arret du serveur est repris ; activer
le planning un jeudi ne declenche rien tout de suite (le premier passage est le mercredi suivant). Il tourne en production, ou avec
`IA_PLANIFICATEUR=on` ; l'administrateur le suspend ou le reactive depuis l'ecran admin (`PUT /ia/planning`).

**Regle de securite** (`ia-decision.ts`) : le nouveau modele ne **remplace le modele actif que s'il fait au moins aussi bien**.
La comparaison porte sur les semaines posterieures a la derniere vue par le modele actif : des matchs que l'actif n'avait jamais
vus, que le nouveau a predits en marche avant (poids appris sur le passe) et l'actif avec ses poids figes, sur le meme historique :
meme matchs, aucune fuite. Critere : la part des 11 titulaires predits ; a egalite, la perte logarithmique (probabilites mieux
calibrees). Sinon le modele est **quand meme garde dans l'historique** des modeles (non actif) avec la raison du refus :

| decision | quand |
|---|---|
| `remplace` | au moins aussi bon que l'actif (au moins 10 feuilles comparees) : il devient actif |
| `conserve` | moins bon, ou moins de 10 feuilles posterieures a ce que l'actif avait vu (comparaison impossible) : l'actif reste |
| `sans_actif` | aucun modele actif : le nouveau est range dans l'historique, jamais active tout seul (un modele desactive a la main le reste) |

Un lancement manuel recoit le meme avis (`decision`, `appliquee: false`) mais n'active jamais : c'est l'administrateur qui decide.
Les dispositifs saisis apres coup sur d'anciens matchs sont appris a chaque reentrainement ; ils ne changent le modele actif
qu'avec les matchs de la semaine suivante, quand la comparaison a de quoi se faire.

#### Le dispositif en direct
Le modele de dispositif n'est utilise en direct (rapport d'equipe, rapport pre-match et PPTX, fiche club) que s'il a **appris**
(au moins 8 dispositifs saisis) **et fait au moins aussi bien que le moteur a regles sur les memes matchs** pendant
l'entrainement (`poids.systemeRetenu`) ; un modele non verifie ne remplace jamais le moteur. Il **choisit** alors le dispositif
et sa probabilite (`systemeProbable.modele`), la preuve (dispositifs saisis, numeros de maillot, fiabilite) reste celle des
donnees ; sans aucune preuve, pas de systeme : il ne devine jamais a partir de rien.

- `GET    /ia/etat` : modele actif, entrainement en cours, dernier entrainement, matchs disponibles par saison, planning
- `POST   /ia/entrainements` `{ optimiser?, saisonIds? }` : lance un entrainement (`201`, `409` s'il y en a deja un)
- `GET    /ia/entrainements` · `GET /ia/entrainements/:id` (resultat complet, decision, poids de depart, vocabulaire) · `GET /ia/entrainements/:id/resume` (progression) · `POST /ia/entrainements/:id/annuler`
- `GET    /ia/modeles` · `POST /ia/modeles/:id/activer` · `POST /ia/modeles/desactiver` · `DELETE /ia/modeles/:id` (pas le modele actif)
- `GET    /ia/planning` · `PUT /ia/planning` `{ actif }` : reentrainement automatique (actif ou non, prochain passage, dernier passage et son verdict)

Toutes ces routes sont reservees a l'administrateur (`403` pour les autres, d'apres le contexte d'acces lu en base). Avec peu de
matchs (la base d'exemple n'en compte que 138), l'IA fait a peu pres jeu egal avec les methodes simples : elle devient utile
quand les saisons s'accumulent ; l'ecran admin (`/admin/ia`) dit honnetement si elle fait mieux, pareil ou moins bien.

### Import FMI
- `POST   /fmi/import` — multipart/form-data, champ `file` (PDF).
  Execute le parseur, cree le match + compositions + evenements.
  Si le `numeroFmi` existe deja, **met a jour** au lieu de dupliquer.
  La reponse contient `avertissements` (donnees partielles : compositions
  incompletes, equipes non rattachees...).
- `POST   /fmi/import-batch` — champ `files` repete. Renvoie un **rapport par
  fichier** (`statut` : `importe` / `mis_a_jour` / `echec`, `code` d'echec :
  `parse_impossible` / `fmi_invalide` / `erreur_interne`, `avertissements`) et
  le bilan du lot (`nouveaux`, `mis_a_jour`, `echecs`, `avec_avertissements`).
  `ok` vaut `false` s'il y a au moins un echec ou si la reconstruction des
  effectifs a echoue.

### Blessures
Une blessure qui chevauche une autre du meme joueur est refusee (`409`,
`code: "BLESSURE_CHEVAUCHANTE"`, liste `conflits`) sauf `forcer: true`.

### Authentification et sessions
- `POST /auth/login` (public, limite par IP et par login) : jeton d'acces **15 min** + jeton de rafraichissement (opaque,
  30 jours glissants, stocke en base sous forme d'empreinte). `POST /auth/refresh` : rotation (rejeu d'un jeton deja
  remplace = toute la famille revoquee). `POST /auth/logout`, `POST /auth/logout-all` (tous les appareils : version de
  jeton incrementee, jetons d'acces deja emis refuses). `POST /auth/change-password` (politique : 12 caracteres,
  pas de mot de passe courant ni de nom ; ferme les autres sessions). `POST /auth/cgu` (acceptation versionnee).
- 5 echecs consecutifs : compte verrouille 15 min (`429`). Compte desactive : `403` avec le bon mot de passe.
- Mot de passe **temporaire a usage unique**, tire au hasard a la creation et a la reinitialisation : tant qu'il n'est pas
  change, toute route autre que profil / changement de mot de passe / deconnexion repond `403 MOT_DE_PASSE_A_CHANGER`.
- Le navigateur ne voit jamais les jetons : le serveur Next les range dans des cookies HttpOnly (voir le README du front).
- Voir aussi `SECURITE-RGPD.md` a la racine du depot.

### Comptes et roles
Trois roles : `admin`, `referent` (referent d'un club) et `user` (educateur).
- `GET/POST /utilisateurs` · `GET/PATCH/DELETE /utilisateurs/:id` : reserves a l'administrateur et au referent.
  L'**administrateur** gere tous les comptes. Le **referent** ne voit et ne gere que les comptes `user` de SON club :
  il peut en creer autant qu'il veut (mot de passe temporaire aleatoire, renvoye une fois, a transmettre hors bande), leur
  attribuer des equipes de son club (aucune equipe = toutes), les modifier, reinitialiser leur mot de passe
  (`reinitialiserMotDePasse: true`), les desactiver ou reactiver (`actif`) et les supprimer. Il ne peut jamais
  creer d'admin ni de referent, ni sortir de son club : `403` ; un compte hors de son perimetre est `404`.
  Les droits sont lus en base a chaque appel (pas dans le jeton).
- Chaque compte renvoie son **createur** (`createur: { id, login, prenom, nom }`, `null` pour un compte anterieur au
  suivi ou cree a l'amorcage, `createurSupprime: true` si ce compte a disparu depuis). Il est fixe a la creation et ne
  se modifie pas.
- **Saisons consultables** d'un educateur : `toutesSaisons` (defaut `true` : comptes existants et creations par l'API sans
  precision) ou `toutesSaisons: false` + `saisonIds` (saisons passees visibles en plus de la saison actuelle et des
  suivantes ; liste vide = la saison actuelle seulement). Les identifiants inconnus sont refuses (`400`). Un admin ou un
  referent voit toujours tout.

### Perimetre d'acces (filtrage cote API)
Chaque requete authentifiee passe par `AccesGuard` (`src/features/acces`) : le compte, ses equipes attribuees et ses saisons
ouvertes sont lus **en base** a chaque appel (jamais dans le jeton) ; une restriction posee par un gestionnaire joue
immediatement et un compte supprime perd l'acces tout de suite (`401`). La politique est dans `features/acces/contexte-acces.ts`. Le front
ne filtre rien : il affiche ce que l'API renvoie.

| | admin | referent | educateur |
|---|---|---|---|
| Club | tous | le sien | le sien |
| Equipes de son club | toutes | toutes | celles attribuees (aucune = toutes) ; une equipe attribuee l'est aussi sur les autres saisons (meme empreinte, ou meme categorie + division quand la poule change) |
| Saisons | toutes | toutes | selon `toutesSaisons` / `saisonIds` |

- **Donnees de championnat** (matchs, classements, clubs, equipes et joueurs adverses, arbitres, entraineurs, rapports de
  scouting, analyses) : lisibles par tous les comptes connectes, **hors des saisons fermees au compte** : listes filtrees,
  lecture par identifiant `404`, parametre `saisonId` ferme `404` (ou liste vide). Sans `saisonId` ni `equipeId`, une analyse
  ou un bilan d'un compte restreint porte sur la saison actuelle. Pour un joueur d'un autre club, les champs prives
  (licence, date de naissance, morphologie, sante, fatigue, commentaire) sont retires : la matrice est definie dans
  `features/acces/visibilite.ts` et appliquee aussi par un intercepteur global sur toutes les reponses.
- **Donnees medicales** : une blessure appartient au club qui l'a saisie ; seul ce club la lit (`404` sinon), elle ne
  suit pas le joueur s'il change de club et n'entre dans aucune statistique, analyse, recherche ni export d'un autre club.
  Lectures et ecritures tracees (journal d'audit). `test/features/acces/isolation-clubs.http.spec.ts` parcourt toutes
  les routes de lecture pour chaque role des deux clubs.
- **Donnees privees d'un club** (seances, plans de jeu, blessures, effectif saisi) et **ecritures** : limitees au club du compte
  et, pour un educateur, a ses equipes ; une equipe d'un autre club ou non attribuee est `403` (`404` si sa saison est fermee).
  Un match ne se programme ou ne se modifie que si l'un des deux clubs est le sien ; rien ne se deplace vers un autre club
  ou une autre equipe. Exception, volontaire : les **systemes de jeu** (`PATCH /matchs/:id/dispositifs`) se renseignent sur
  n'importe quel match d'une saison ouverte tant qu'ils sont vides ; un systeme deja saisi ne se corrige que sur un match que
  l'on gere.
- **Reserve a l'administrateur** : creer, modifier, activer, supprimer une saison ; supprimer un club ; renommer ou supprimer
  un arbitre ; `POST /seed/reset` ; les maintenances. Le referent gere les equipes et le club de son club ; tout compte peut ajouter un
  club adverse, un arbitre, importer une feuille FMI et relancer la derivation.
- Limite connue : les totaux cumules d'un joueur, d'un arbitre ou d'un entraineur (denormalises sur toute sa carriere) ne se
  decoupent pas par saison et restent visibles ; tout ce qui est ventile par saison est filtre.
- Les tests `test/features/acces/acces.http.spec.ts` demarrent l'application entiere (vrais gardes, base de test) et appellent l'API
  avec les jetons d'un admin, d'un referent et de plusieurs educateurs.

### Administration
- `POST   /seed/reset` — vide et recree les donnees de demonstration (administrateur seulement ; refuse sur Postgres).
- `GET    /audit?action=&utilisateurId=&depuis=&jusqua=&page=&parPage=` — journal d'audit (administrateur, lecture seule ;
  `action=alerte.*` pour les alertes). Aucune route ne modifie ni n'efface une trace ; purge automatique apres 12 mois.

## Exemples

```bash
# Modifier un joueur
curl -X PATCH http://localhost:4000/api/joueurs/chapo-5 \
  -H "Content-Type: application/json" \
  -d '{"scoreForme":88,"commentaire":"Capitaine en forme"}'

# Ajouter un entrainement (charge calculee automatiquement)
curl -X POST http://localhost:4000/api/entrainements \
  -H "Content-Type: application/json" \
  -d '{"equipeId":"chapo-s","date":"2026-02-01","type":"Tactique","theme":"Pressing","dureeMin":90,"intensite":7,"presents":20,"total":22}'

# Importer une feuille FMI
curl -X POST http://localhost:4000/api/fmi/import \
  -F "file=@parser/tests/fixtures/FMI_reference_anonyme.pdf"
```

## Qualite du code

```bash
npm run lint            # ESLint (typescript-eslint) sur src/ et test/ ; les regles qui echouent sur l'existant sont en "warn"
npm run lint:fix
npm run format:check    # Prettier (.prettierrc) ; npm run format pour appliquer
npm run openapi:check   # regenere le contrat dans dist/ et echoue s'il differe de openapi.json (npm run openapi:generate pour le mettre a jour)
```

## Tests

```bash
npm test                      # Jest : services sur une base SQLite en memoire (sql.js), sans mock
cd parser
pip install -r requirements-dev.txt
pytest tests                  # parseur FMI : feuille de reference + PDF de parser/tests/fixtures/
```

Les PDF de non-regression a ajouter sont listes dans `parser/tests/fixtures/README.md`.

## Arborescence

Une **feature** = un dossier de `src/features/`, avec tout ce qui la concerne : entite(s), DTO, service, controleur, module et la
logique pure qui n'est utile qu'a elle. Rien n'est partage entre features par un fichier fourre-tout : ce qui sert a
plusieurs vit dans `src/common/` (utilitaires sans domaine) ou dans la feature qui possede le concept (`matchs/minutes.ts`
est importe par `joueurs` et `tactiques`).

```
foot-analytics-api/
├── parser/                       # parseur FMI (Python) et ses tests
├── src/
│   ├── main.ts                   # demarrage (CORS, prefixe /api, validation, taches d'amorcage)
│   ├── app.module.ts             # assemble les modules + gardes globaux (JWT puis perimetre d'acces)
│   ├── common/                   # utilitaires transverses : dates, saison d'une date, recherche floue, niveaux de log
│   ├── database/                 # connexion (sqlite sql.js / postgres), registre des entites, migrations, copie SQLite -> Postgres
│   │   └── migrations/
│   └── features/
│       ├── acces/                # politique d'acces (club, equipes, saisons), garde global, decorateur @Acces()
│       ├── auth/                 # login, jetons JWT, gardes, @Public()
│       ├── utilisateurs/         # comptes, roles, saisons consultables
│       ├── clubs/  saisons/  equipes/
│       ├── matchs/               # match + composition + evenements, systeme de jeu, minutes, programme
│       ├── joueurs/              # joueurs, stats par equipe, fatigue, parcours et statut de mutation
│       ├── entrainements/  blessures/  tactiques/
│       ├── arbitres/  coachs/  scouting/  classement/  stats/
│       ├── analyse/              # tendances, rapport d'equipe, rapport pre-match (+ export PowerPoint, modele/), situation, numeros de maillot
│       ├── ia/                   # IA : entrainement (marche avant), modeles actifs, reentrainement du mercredi et sa regle de securite, dispositif en direct
│       ├── fmi/                  # import des feuilles de match (appelle parser/parse_fmi.py)
│       ├── derivation/           # recalcul des effectifs, classements et cumuls apres import
│       └── seed/                 # donnees de demonstration
├── test/                         # miroir de src/ : un fichier <nom>.spec.ts par fichier teste
│   ├── common/  database/  features/
│   └── support/                  # base de test (sqlite / Postgres), monde de test, application complete (app-test.ts)
└── .env.example
```

Dans une feature : `x.entity.ts` (une entite par fichier), `x.dto.ts`, `x.service.ts`, `x.controller.ts`, `x.module.ts`, plus
les fichiers de logique pure (`fatigue.ts`, `tendances.ts`...), sans dependance a Nest ni a la base, testes tels quels.
Les imports internes a une feature sont relatifs (`./x.service`) ; entre features, ils passent par l'alias `@/`
(`@/features/matchs/minutes`). Les tests utilisent `@test/` pour leurs outils (`@test/support/test-db`).
