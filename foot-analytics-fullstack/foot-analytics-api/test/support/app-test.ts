// test/support/app-test.ts
//
// Application COMPLETE (vrais modules, vrais gardes) sur une base de test neuve, ecoutant sur un port libre, pour les
// tests d'acces : on y appelle l'API avec les jetons de vrais comptes (admin, referent, educateur) et on verifie
// ce que chacun peut lire et ecrire. Aucune route n'est mockee.
//
//   const t = await creerAppTest();            // afterEach(() => t.fermer())
//   const monde = await t.monde();             // 2 clubs, 3 saisons, equipes, matchs...
//   const educ = await t.compte({ login: "LDURAND", role: "user", clubId: monde.ol.id, toutesSaisons: false });
//   const r = await t.appel(educ)("GET", "/matchs");     // { statut: 200, corps: [...] }

import "reflect-metadata";
import { INestApplication, Module, ValidationPipe } from "@nestjs/common";
import { NestFactory, APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ConfigModule } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import { DataSource, DeepPartial } from "typeorm";

import { Utilisateur } from "@/features/utilisateurs/utilisateur.entity";
import { ExercicesModule } from "@/features/exercices/exercices.module";
import { PlanningSeancesModule } from "@/features/planning-seances/planning-seances.module";
import { AccesGuard } from "@/features/acces/acces.guard";
import { VisibiliteInterceptor } from "@/features/acces/visibilite.interceptor";
import { AccesModule } from "@/features/acces/acces.module";
import { AuthModule } from "@/features/auth/auth.module";
import { ConservationModule } from "@/features/conservation/conservation.module";
import { DemandesDroitsModule } from "@/features/demandes-droits/demandes-droits.module";
import { DroitsModule } from "@/features/droits/droits.module";
import { AuthService } from "@/features/auth/auth.service";
import { JwtAuthGuard } from "@/features/auth/auth.guards";
import { ClubsModule } from "@/features/clubs/clubs.module";
import { CalendrierFffModule } from "@/features/calendrier-fff/calendrier-fff.module";
import { AnalyseJeuModule } from "@/features/analyse-jeu/analyse-jeu.module";
import { ApresMatchModule } from "@/features/apres-match/apres-match.module";
import { PlanningEquipeModule } from "@/features/planning-equipe/planning-equipe.module";
import { DirectModule } from "@/features/direct/direct.module";
import { FairPlayModule } from "@/features/fair-play/fair-play.module";
import { EquipesModule } from "@/features/equipes/equipes.module";
import { JoueursModule } from "@/features/joueurs/joueurs.module";
import { MatchsModule } from "@/features/matchs/matchs.module";
import { EntrainementsModule } from "@/features/entrainements/entrainements.module";
import { BlessuresModule } from "@/features/blessures/blessures.module";
import { ScoutingModule } from "@/features/scouting/scouting.module";
import { ClassementModule } from "@/features/classement/classement.module";
import { StatsModule } from "@/features/stats/stats.module";
import { FmiModule } from "@/features/fmi/fmi.module";
import { DerivationModule } from "@/features/derivation/derivation.module";
import { ArbitresModule } from "@/features/arbitres/arbitres.module";
import { AnalyseModule } from "@/features/analyse/analyse.module";
import { CoachsModule } from "@/features/coachs/coachs.module";
import { SaisonsModule } from "@/features/saisons/saisons.module";
import { UtilisateursModule } from "@/features/utilisateurs/utilisateurs.module";
import { TactiquesModule } from "@/features/tactiques/tactiques.module";
import { IaModule } from "@/features/ia/ia.module";
import { SanteModule } from "@/features/sante/sante.module";
import { SeedModule } from "@/features/seed/seed.module";
import { LimiteurGuard, LimitesModule } from "@/features/limites/limites.module";
import { AccueilModule } from "@/features/accueil/accueil.module";
import { AuditModule } from "@/features/audit/audit.module";

import { fabriques, optionsBaseTest } from "./test-db";

interface Reponse<T = any> {
  statut: number;
  corps: T;
}
type Appeler = (methode: string, chemin: string, corps?: unknown) => Promise<Reponse>;

export interface AppTest {
  app: INestApplication;
  ds: DataSource;
  f: ReturnType<typeof fabriques>;
  /** Cree un compte (mot de passe fictif) et le renvoie avec son jeton. */
  compte(extra: DeepPartial<Utilisateur> & { login: string; role: string }): Promise<{ user: Utilisateur; jeton: string }>;
  /** Un client HTTP authentifie par ce jeton ; sans jeton, anonyme. */
  appel(compte?: { jeton: string }): Appeler;
  /** Une requete avec les en-tetes de son choix (session d'invite, jeton absent ou faux...). */
  requete(methode: string, chemin: string, corps?: unknown, entetes?: Record<string, string>): Promise<Reponse>;
  fermer(): Promise<void>;
}

export async function creerAppTest(): Promise<AppTest> {
  process.env.AUTO_SEED = "false"; // pas de donnees de demonstration : le test construit son propre monde
  process.env.ENTRETIEN_AUTO = "false"; // pas d'entretien planifie des comptes : les tests l'appellent a la main
  process.env.CONSERVATION_AUTO = "false"; // idem pour la purge de conservation
  const { options, supprimer } = await optionsBaseTest();

  @Module({
    imports: [
      ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
      TypeOrmModule.forRoot(options),
      AccesModule,
      SeedModule,
      ClubsModule,
      EquipesModule,
      CalendrierFffModule,
      DirectModule,
      ApresMatchModule,
      PlanningEquipeModule,
      AnalyseJeuModule,
      FairPlayModule,
      ExercicesModule,
      PlanningSeancesModule,
      JoueursModule,
      MatchsModule,
      EntrainementsModule,
      BlessuresModule,
      ScoutingModule,
      ClassementModule,
      StatsModule,
      FmiModule,
      DerivationModule,
      ArbitresModule,
      AnalyseModule,
      CoachsModule,
      SaisonsModule,
      AuthModule,
      ConservationModule,
      DroitsModule,
      DemandesDroitsModule,
      UtilisateursModule,
      TactiquesModule,
      IaModule,
      SanteModule,
      LimitesModule,
      AuditModule,
      AccueilModule,
    ],
    providers: [
      { provide: APP_GUARD, useClass: JwtAuthGuard },
      { provide: APP_GUARD, useClass: AccesGuard },
      { provide: APP_GUARD, useClass: LimiteurGuard },
      { provide: APP_INTERCEPTOR, useClass: VisibiliteInterceptor },
    ],
  })
  class AppDeTest {}

  const app = await NestFactory.create(AppDeTest, { logger: false });
  app.setGlobalPrefix("api");
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: false }));
  await app.listen(0);
  const base = `${await app.getUrl()}/api`.replace("[::1]", "localhost");
  const ds = app.get(DataSource);
  const auth = app.get(AuthService);
  const requete = async (methode: string, chemin: string, corps: unknown, entetes: Record<string, string>): Promise<Reponse> => {
    const res = await fetch(`${base}${chemin}`, {
      method: methode,
      headers: { "Content-Type": "application/json", ...entetes },
      body: corps === undefined ? undefined : JSON.stringify(corps),
    });
    const texte = await res.text();
    let json: any = null;
    try {
      json = texte ? JSON.parse(texte) : null;
    } catch {
      json = texte;
    }
    return { statut: res.status, corps: json };
  };

  return {
    app,
    ds,
    f: fabriques(ds),
    async compte(extra) {
      const repo = ds.getRepository(Utilisateur);
      const user = await repo.save(
        repo.create({
          prenom: extra.login.slice(0, 1),
          nom: extra.login.slice(1),
          passwordHash: "x",
          mustChangePassword: false,
          equipeIds: [],
          toutesSaisons: true,
          saisonIds: null,
          ...extra,
        } as DeepPartial<Utilisateur>),
      );
      return { user, jeton: auth.sign(user) };
    },
    appel(compte) {
      return (methode, chemin, corps) => requete(methode, chemin, corps, compte ? { Authorization: `Bearer ${compte.jeton}` } : {});
    },
    requete: (methode, chemin, corps, entetes) => requete(methode, chemin, corps, entetes ?? {}),
    async fermer() {
      await app.close();
      await supprimer();
    },
  };
}
