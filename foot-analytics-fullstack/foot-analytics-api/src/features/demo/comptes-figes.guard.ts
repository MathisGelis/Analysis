// src/features/demo/comptes-figes.guard.ts

import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";

/** Dans la demonstration, les comptes se regardent mais ne changent pas : un mot de passe modifie fermerait la porte au presentateur. */
@Injectable()
export class ComptesFigesGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const { method, path } = ctx.switchToHttp().getRequest() as { method: string; path: string };
    if (method !== "GET" && /\/(utilisateurs|auth\/change-password)(\/|$)/i.test(path))
      throw new ForbiddenException("Les comptes ne se modifient pas dans la démonstration.");
    return true;
  }
}
