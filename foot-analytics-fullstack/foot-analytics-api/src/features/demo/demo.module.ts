// src/features/demo/demo.module.ts
import { Module } from "@nestjs/common";

import { AuthModule } from "@/features/auth/auth.module";
import { DerivationModule } from "@/features/derivation/derivation.module";
import { FmiModule } from "@/features/fmi/fmi.module";
import { SaisonsModule } from "@/features/saisons/saisons.module";

import { DemoController } from "./demo.controller";
import { DemoService } from "./demo.service";

@Module({ imports: [FmiModule, DerivationModule, SaisonsModule, AuthModule], controllers: [DemoController], providers: [DemoService] })
export class DemoModule {}
