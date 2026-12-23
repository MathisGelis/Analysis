// src/features/club-demo/lib/mode.ts

/** Ce site montre-t-il le club fictif ? Lu cote serveur seulement ; l'API doit avoir la meme variable (features/demo). */
export const modeDemo = (env: Record<string, string | undefined> = process.env): boolean => env.MODE_DEMO === "true";
