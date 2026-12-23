// src/features/demo/demo.controller.ts
//
// Routes du club de demonstration, montees seulement en MODE_DEMO (voir app.module.ts) : sur le vrai site elles n'existent pas.

import { Body, Controller, Get, HttpCode, Post, StreamableFile } from "@nestjs/common";
import { IsIn } from "class-validator";

import { Acces } from "@/features/acces/acces.decorator";
import { ContexteAcces } from "@/features/acces/contexte-acces";

import { DemoService } from "./demo.service";

class RoleDemoDto {
  @IsIn(["referent", "educateur"]) role: "referent" | "educateur";
}

@Controller("demo")
export class DemoController {
  constructor(private readonly svc: DemoService) {}

  @Get() reperes() {
    return this.svc.reperes();
  }

  @Get("feuille") feuille() {
    return new StreamableFile(this.svc.feuille(), { type: "application/pdf", disposition: 'attachment; filename="feuille-exemple.pdf"' });
  }

  @Post("reinitialisation") @HttpCode(200) reinitialiser() {
    return this.svc.reinitialiser();
  }

  @Post("role") @HttpCode(200) role(@Acces() ctx: ContexteAcces, @Body() dto: RoleDemoDto) {
    return this.svc.changerDeRole(ctx.compte.id, dto.role);
  }
}
