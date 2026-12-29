"use client";
// src/features/shell/lib/theme-context.tsx
//
// Provider de theme cote CLIENT. Le hook useTheme() est utilise par les
// composants interactifs (SettingsDrawer, etc.).
//
// Note : les fonctions helper serveur (getServerTheme, themeBootstrapScript)
// sont dans theme-server.ts pour ne pas etre bundle cote client. Ne pas
// les re-exporter ici.

import { createContext, useCallback, useContext, useEffect, useState } from "react";

export type Theme = "dark" | "light";

interface ThemeContextValue {
  theme: Theme;
  toggle: () => void;
  set: (t: Theme) => void;
  /** Realigne `theme` sur le mode affiche. */
  relire: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const STORAGE_KEY = "fa.theme";
const COOKIE_NAME = "fa_theme";

const modeReel = (): Theme => (document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark");

export function ThemeProvider({
  initialTheme = "dark",
  children,
}: {
  initialTheme?: Theme;
  children: React.ReactNode;
}) {
  const [theme, setThemeState] = useState<Theme>(initialTheme);

  // Au mount : le choix garde, s'il y en a un. Surtout pas de changement d'etat sans raison ici : une mise a jour du contexte avant la fin
  // de l'hydratation fait redessiner toute la page par le navigateur (contenu un instant en double).
  useEffect(() => {
    const garde = localStorage.getItem(STORAGE_KEY);
    if (garde === "dark" || garde === "light") setThemeState(garde);
  }, []);

  // Sans choix garde, le script anti-flash suit l'appareil : le mode reel est sur <html>. Lu seulement quand on ouvre les reglages.
  const relire = useCallback(() => setThemeState(modeReel()), []);

  const apply = useCallback((t: Theme) => {
    document.documentElement.setAttribute("data-theme", t);
    localStorage.setItem(STORAGE_KEY, t);
    document.cookie = `${COOKIE_NAME}=${t}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    setThemeState(t);
  }, []);

  const toggle = useCallback(() => {
    apply(modeReel() === "dark" ? "light" : "dark");
  }, [apply]);

  const set = useCallback((t: Theme) => apply(t), [apply]);

  return (
    <ThemeContext.Provider value={{ theme, toggle, set, relire }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme doit etre utilise dans <ThemeProvider>");
  return ctx;
}
