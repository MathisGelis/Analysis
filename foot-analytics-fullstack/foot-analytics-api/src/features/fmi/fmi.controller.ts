// src/features/fmi/fmi.controller.ts

import { ApiBody, ApiConsumes, ApiCreatedResponse } from "@nestjs/swagger";
import { FichierUniqueDto, FichiersMultiplesDto, ResultatLibreDto } from "@/openapi/reponses.dto";
import {
  BadRequestException,
  Body,
  Controller,
  Post,
  Query,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor, FilesInterceptor } from "@nestjs/platform-express";

import { Acces } from "@/features/acces/acces.decorator";
import { AdministrateurGuard } from "@/features/acces/administrateur.guard";
import { ContexteAcces } from "@/features/acces/contexte-acces";

import { FeuillePapierDto } from "./feuille-papier.dto";
import { estPdf, FmiService } from "./fmi.service";

const MESSAGE_NON_PDF = "Le fichier n'est pas un PDF.";

// La taille et le nombre de fichiers sont limites par MulterModule (voir fmi.module.ts) : 413 si trop gros, 400 si trop nombreux.
function exigerPdf(files: { buffer: Buffer }[]): void {
  if (files.some((f) => !estPdf(f.buffer))) throw new BadRequestException(MESSAGE_NON_PDF);
}

@Controller("fmi")
export class FmiController {
  constructor(private svc: FmiService) {}

  // POST /fmi/parse  (multipart, champ "file") -> dry-run, ne cree rien en base.
  // Utile pour diagnostiquer une FMI qui ne s'importe pas correctement :
  // retourne le JSON brut tel que le parser le voit, plus un diagnostic
  // sur les champs vitaux. Reserve a l'administrateur : la sortie brute contient toutes les donnees de la feuille
  // (licences des deux equipes et des officiels), sans le filtrage de la matrice de visibilite.
  @ApiCreatedResponse({ type: ResultatLibreDto })
  @ApiConsumes("multipart/form-data")
  @ApiBody({ type: FichierUniqueDto })
  @Post("parse")
  @UseGuards(AdministrateurGuard)
  @UseInterceptors(FileInterceptor("file"))
  async parseDebug(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException("Aucun fichier recu (champ 'file').");
    exigerPdf([file]);
    const parsed = await (this.svc as any).parseBuffer(file.buffer, file.originalname);
    // Diagnostic : champs vitaux + compositions
    const diagnostic = {
      numero_match: parsed?.numero_match ?? null,
      date: parsed?.date ?? null,
      journee: parsed?.journee ?? null,
      equipe_recevante: parsed?.equipe_recevante ?? null,
      equipe_visiteuse: parsed?.equipe_visiteuse ?? null,
      score: parsed?.score_recevant != null && parsed?.score_visiteur != null ? `${parsed.score_recevant}-${parsed.score_visiteur}` : null,
      compo_recevante: parsed?.compo_recevante?.length ?? 0,
      compo_visiteuse: parsed?.compo_visiteuse?.length ?? 0,
      cartons: parsed?.cartons?.length ?? 0,
      cartonsVerts: parsed?.cartons_verts?.length ?? 0,
      buteurs: parsed?.buteurs?.length ?? 0,
      remplacements: parsed?.remplacements?.length ?? 0,
      officiels: parsed?.officiels?.length ?? 0,
      encadrement: parsed?.encadrement?.length ?? 0,
    };
    // Liste des problemes detectes
    const problemes: string[] = [];
    if (!diagnostic.equipe_recevante) problemes.push("equipe recevante non extraite");
    if (!diagnostic.equipe_visiteuse) problemes.push("equipe visiteuse non extraite");
    if (!diagnostic.score) problemes.push("score non extrait");
    if (!diagnostic.numero_match) problemes.push("numero FMI non extrait");
    if (diagnostic.compo_recevante + diagnostic.compo_visiteuse < 11) {
      problemes.push("compositions tres courtes — possible probleme d'extraction");
    }
    return { diagnostic, problemes, parsed_brut: parsed };
  }

  // POST /fmi/import?recompute=false  (multipart, champ "file")
  @ApiCreatedResponse({ type: ResultatLibreDto })
  @ApiConsumes("multipart/form-data")
  @ApiBody({ type: FichierUniqueDto })
  @Post("import")
  @UseInterceptors(FileInterceptor("file"))
  async import(@Acces() ctx: ContexteAcces, @UploadedFile() file: Express.Multer.File, @Query("recompute") recompute?: string) {
    if (!file) throw new BadRequestException("Aucun fichier recu (champ 'file').");
    exigerPdf([file]);
    return this.svc.importPdf(file.buffer, file.originalname, recompute !== "false", ctx.compte);
  }

  // POST /fmi/papier  (JSON) -> feuille de match papier saisie dans le formulaire. La photo reste dans le navigateur : elle n'est
  // jamais envoyee. Meme acces et meme trace d'audit que l'import d'une FMI numerique.
  @ApiCreatedResponse({ type: ResultatLibreDto })
  @Post("papier")
  async papier(@Acces() ctx: ContexteAcces, @Body() dto: FeuillePapierDto) {
    return this.svc.importPapier(dto, ctx.compte);
  }

  // POST /fmi/import-batch  (multipart, champ "files" repete) -> dossier complet
  @ApiCreatedResponse({ type: ResultatLibreDto })
  @ApiConsumes("multipart/form-data")
  @ApiBody({ type: FichiersMultiplesDto })
  @Post("import-batch")
  @UseInterceptors(FilesInterceptor("files"))
  async importBatch(@Acces() ctx: ContexteAcces, @UploadedFiles() files: Express.Multer.File[]) {
    if (!files?.length) {
      throw new BadRequestException("Aucun fichier recu (champ 'files').");
    }
    exigerPdf(files);
    return this.svc.importMany(
      files.map((f) => ({ buffer: f.buffer, originalname: f.originalname })),
      ctx.compte,
    );
  }
}
