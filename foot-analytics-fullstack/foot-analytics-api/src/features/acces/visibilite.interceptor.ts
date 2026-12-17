// src/features/acces/visibilite.interceptor.ts

import { CallHandler, ExecutionContext, Injectable, NestInterceptor, StreamableFile } from "@nestjs/common";
import { from, Observable, switchMap } from "rxjs";

import type { ContexteAcces } from "./contexte-acces";
import { filtrerPourCompte } from "./filtre-compte";
import { MineursService } from "./mineurs.service";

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
    const requete = ctx.switchToHttp().getRequest();
    const acces = requete?.acces as ContexteAcces | undefined;
    // Une ecriture sur les joueurs, les equipes ou un import de feuilles peut changer qui est protege : on recalcule.
    const ecriture =
      requete?.method &&
      requete.method !== "GET" &&
      /\/(joueurs|equipes|fmi|matchs)\b/.test(String(requete.url ?? "")) &&
      !/recherche/.test(String(requete.url ?? ""));
    return next.handle().pipe(
      switchMap((corps) => {
        if (ecriture) this.mineurs.oublier();
        if (!acces || acces.admin || corps instanceof StreamableFile || Buffer.isBuffer(corps)) return [corps];
        return from(filtrerPourCompte(acces, corps, this.mineurs));
      }),
    );
  }
}
