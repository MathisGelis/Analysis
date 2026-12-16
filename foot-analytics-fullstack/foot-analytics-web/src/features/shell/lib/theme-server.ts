// Helpers theme cote SERVEUR, importes par layout.tsx (Server Component). Pas de "use client" : en App Router, une fonction
// d'un fichier "use client" n'est pas utilisable cote serveur ; le Provider et useTheme() restent cote client.

import { cookies } from "next/headers";

export type Theme = "dark" | "light";
/** Le design de l'app : « soiree » (Soiree de match, d'origine, par defaut) ou « unslop ». */
export type Design = "soiree" | "unslop";

const COOKIE_NAME = "fa_theme";
const STORAGE_KEY = "fa.theme";
const COOKIE_DESIGN = "fa_design";
const STORAGE_DESIGN = "fa.design";

/**
 * Lit le theme depuis le cookie pose par le client ; "dark" par defaut sans cookie. Sert a poser data-theme des le rendu
 * SSR, sans flash a l'hydratation.
 */
export async function getServerTheme(): Promise<Theme> {
  try {
    const v = (await cookies()).get(COOKIE_NAME)?.value;
    return v === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

/** Lit le design depuis son cookie : « soiree » par defaut, comme avant l'arrivee du second design. */
export async function getServerDesign(): Promise<Design> {
  try {
    return (await cookies()).get(COOKIE_DESIGN)?.value === "unslop" ? "unslop" : "soiree";
  } catch {
    return "soiree";
  }
}

/**
 * Script inline a placer dans <head> AVANT React : lit localStorage ou prefers-color-scheme et pose data-theme sur <html>.
 * Doit etre une chaine simple, executable telle quelle : pas de template literal reference a du runtime.
 */
export const themeBootstrapScript = `
(function () {
  try {
    var t = localStorage.getItem("${STORAGE_KEY}");
    if (t !== "dark" && t !== "light") {
      t = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches
        ? "light" : "dark";
    }
    document.documentElement.setAttribute("data-theme", t);
    var d = localStorage.getItem("${STORAGE_DESIGN}");
    if (d === "unslop" || d === "soiree") document.documentElement.setAttribute("data-design", d);
  } catch (e) {
    document.documentElement.setAttribute("data-theme", "dark");
  }
})();
`;
