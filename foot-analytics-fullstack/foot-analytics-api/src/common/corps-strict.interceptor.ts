// src/common/corps-strict.interceptor.ts
import { BadRequestException, CallHandler, ExecutionContext, Injectable, mixin, NestInterceptor, Type } from "@nestjs/common";
import { getMetadataStorage } from "class-validator";
import { Observable } from "rxjs";

/**
 * Refuse (400) tout champ du corps absent du DTO. Le ValidationPipe global (whitelist, sans forbidNonWhitelisted) retire
 * les champs inconnus AVANT les pipes de route : seul un intercepteur voit le corps brut. Le message ne reprend aucune valeur.
 */
export function CorpsStrict(dto: Type<unknown>): Type<NestInterceptor> {
  @Injectable()
  class CorpsStrictInterceptor implements NestInterceptor {
    intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
      const corps = context.switchToHttp().getRequest<{ body?: unknown }>().body;
      if (corps && typeof corps === "object" && !Array.isArray(corps)) {
        const connus = new Set(
          getMetadataStorage()
            .getTargetValidationMetadatas(dto, "", false, false)
            .map((m) => m.propertyName),
        );
        const inconnus = Object.keys(corps).filter((k) => !connus.has(k));
        if (inconnus.length > 0) {
          throw new BadRequestException(`${inconnus.length} champ(s) non autorise(s) dans le corps de la requete.`);
        }
      }
      return next.handle();
    }
  }
  return mixin(CorpsStrictInterceptor);
}
