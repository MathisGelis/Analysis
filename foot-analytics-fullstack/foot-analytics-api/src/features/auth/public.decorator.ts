// src/features/auth/public.decorator.ts

import { applyDecorators, SetMetadata } from "@nestjs/common";
import { ApiExtension } from "@nestjs/swagger";

/**
 * Decorator @Public() : marque une route comme accessible sans token.
 * Utilise sur POST /auth/login pour pouvoir se connecter.
 */
export const IS_PUBLIC_KEY = "isPublic";
export const Public = () =>
  applyDecorators(
    SetMetadata(IS_PUBLIC_KEY, true),
    // Documentation seulement : openapi.ts retire l'exigence du jeton Bearer sur ces operations.
    ApiExtension("x-public", true),
  );
