// src/features/demo/mode-demo.ts
//
// MODE_DEMO=true : l'API sert un club fictif, a montrer en rendez-vous. Elle travaille alors UNIQUEMENT sur une base en memoire (voir
// database.module.ts), quelles que soient les autres variables : elle ne peut ni lire ni vider une vraie base. Sans ce mode, le module
// de demonstration n'est pas charge et ses routes n'existent pas.

export const modeDemo = (env: Record<string, string | undefined> = process.env): boolean => env.MODE_DEMO === "true";
