// src/features/acces/visibilite.interceptor.ts

import { CallHandler, ExecutionContext, Injectable, NestInterceptor, StreamableFile } from "@nestjs/common";
import { from, Observable, switchMap } from "rxjs";

import type { ContexteAcces } from "./contexte-acces";
import { estJoueurProtege } from "./mineurs";
import { MineursService } from "./mineurs.service";
import { filtrerReponse } from "./visibilite";

/**
 * Filet de securite de la matrice de visibilite (voir visibilite.ts) : sur toute reponse JSON d'une requete
 * authentifiee, un objet porteur d'un clubId qui n'est pas celui du compte perd ses champs prives (licence, date de
 * naissance, morphologie, sante, fatigue, commentaires), et un joueur de moins de 15 ans n'y garde que son prenom et l'initiale
 * de son nom (voir mineurs.ts). L'administrateur voit tout. Fichiers et flux : intacts.
 */
@Injectable()
export class VisibiliteInterceptor implements NestInterceptor {
  constructor(private mineurs: MineursService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const acces = ctx.switchToHttp().getRequest()?.acces as ContexteAcces | undefined;
    return next.handle().pipe(
      switchMap((corps) => {
        if (!acces || acces.admin || corps instanceof StreamableFile || Buffer.isBuffer(corps)) return [corps];
        return from(
          this.mineurs.instantane().then((inst) => {
            const maintenant = new Date();
            return filtrerReponse(
              corps,
              (clubId) => acces.gereClub(clubId),
              {},
              0,
              (o) => estJoueurProtege(o, inst, maintenant),
            );
          }),
        );
      }),
    );
  }
}
