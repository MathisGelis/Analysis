// src/app.module.ts
import { Module } from "@nestjs/common";
import { APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ConfigModule } from "@nestjs/config";

import { DatabaseModule } from "@/database/database.module";
import { SeedModule } from "@/features/seed/seed.module";
import { ClubsModule } from "@/features/clubs/clubs.module";
import { CalendrierFffModule } from "@/features/calendrier-fff/calendrier-fff.module";
import { AnalyseJeuModule } from "@/features/analyse-jeu/analyse-jeu.module";
import { ApresMatchModule } from "@/features/apres-match/apres-match.module";
import { PlanningEquipeModule } from "@/features/planning-equipe/planning-equipe.module";
import { DirectModule } from "@/features/direct/direct.module";
import { EquipesModule } from "@/features/equipes/equipes.module";
import { JoueursModule } from "@/features/joueurs/joueurs.module";
import { MatchsModule } from "@/features/matchs/matchs.module";
import { EntrainementsModule } from "@/features/entrainements/entrainements.module";
import { BlessuresModule } from "@/features/blessures/blessures.module";
import { ScoutingModule } from "@/features/scouting/scouting.module";
import { ExercicesModule } from "@/features/exercices/exercices.module";
import { PlanningSeancesModule } from "@/features/planning-seances/planning-seances.module";
import { FairPlayModule } from "@/features/fair-play/fair-play.module";
import { ClassementModule } from "@/features/classement/classement.module";
import { StatsModule } from "@/features/stats/stats.module";
import { FmiModule } from "@/features/fmi/fmi.module";
import { DerivationModule } from "@/features/derivation/derivation.module";
import { AccueilModule } from "@/features/accueil/accueil.module";
import { ArbitresModule } from "@/features/arbitres/arbitres.module";
import { AnalyseModule } from "@/features/analyse/analyse.module";
import { CoachsModule } from "@/features/coachs/coachs.module";
import { SaisonsModule } from "@/features/saisons/saisons.module";
import { AuthModule } from "@/features/auth/auth.module";
import { ConservationModule } from "@/features/conservation/conservation.module";
import { DemandesDroitsModule } from "@/features/demandes-droits/demandes-droits.module";
import { DroitsModule } from "@/features/droits/droits.module";
import { JwtAuthGuard } from "@/features/auth/auth.guards";
import { AccesGuard } from "@/features/acces/acces.guard";
import { VisibiliteInterceptor } from "@/features/acces/visibilite.interceptor";
import { AccesModule } from "@/features/acces/acces.module";
import { UtilisateursModule } from "@/features/utilisateurs/utilisateurs.module";
import { TactiquesModule } from "@/features/tactiques/tactiques.module";
import { IaModule } from "@/features/ia/ia.module";
import { SanteModule } from "@/features/sante/sante.module";
import { LimiteurGuard, LimitesModule } from "@/features/limites/limites.module";
import { AuditModule } from "@/features/audit/audit.module";
import { DemoModule } from "@/features/demo/demo.module";
import { modeDemo } from "@/features/demo/mode-demo";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    DatabaseModule,
    AccesModule,
    SeedModule,
    ClubsModule,
    EquipesModule,
    CalendrierFffModule,
    DirectModule,
    ApresMatchModule,
    PlanningEquipeModule,
    AnalyseJeuModule,
    JoueursModule,
    MatchsModule,
    EntrainementsModule,
    BlessuresModule,
    ScoutingModule,
    ClassementModule,
    ExercicesModule,
    PlanningSeancesModule,
    FairPlayModule,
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
    // Apres ConfigModule, qui charge les variables : le club fictif, absent du vrai site.
    ...(modeDemo() ? [DemoModule] : []),
  ],
  providers: [
    // Guard global : toute requete sous /api requiert un JWT valide.
    // Les routes marquees @Public() (ex: /auth/login) sont epargnees.
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    // Puis le perimetre du compte (role, club, equipes, saisons), lu en base : voir features/acces.
    { provide: APP_GUARD, useClass: AccesGuard },
    // Enfin les limites de debit, par compte une fois celui-ci connu : voir features/limites.
    { provide: APP_GUARD, useClass: LimiteurGuard },
    // Matrice de visibilite entre clubs, en filet de securite sur toutes les reponses : voir features/acces/visibilite.ts.
    { provide: APP_INTERCEPTOR, useClass: VisibiliteInterceptor },
  ],
})
export class AppModule {}
