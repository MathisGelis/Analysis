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
export type Design = "soiree" | "unslop";

interface ThemeContextValue {
  theme: Theme;
  toggle: () => void;
  set: (t: Theme) => void;
  /** Le design (habillage) : independant du mode sombre / clair. */
  design: Design;
  setDesign: (d: Design) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const STORAGE_KEY = "fa.theme";
const COOKIE_NAME = "fa_theme";
const STORAGE_DESIGN = "fa.design";
const COOKIE_DESIGN = "fa_design";

export function ThemeProvider({
  initialTheme = "dark",
  initialDesign = "soiree",
  children,
}: {
  initialTheme?: Theme;
  initialDesign?: Design;
  children: React.ReactNode;
}) {
  const [theme, setThemeState] = useState<Theme>(initialTheme);
  const [design, setDesignState] = useState<Design>(initialDesign);

  // Au mount : synchronise depuis localStorage (deja pose par le
  // script anti-flash dans <head>, on recupère ici pour le state React).
  useEffect(() => {
    const fromStorage = localStorage.getItem(STORAGE_KEY) as Theme | null;
    if (fromStorage === "dark" || fromStorage === "light") {
      setThemeState(fromStorage);
    }
    const designStocke = localStorage.getItem(STORAGE_DESIGN);
    if (designStocke === "soiree" || designStocke === "unslop") setDesignState(designStocke);
  }, []);

  const apply = useCallback((t: Theme) => {
    document.documentElement.setAttribute("data-theme", t);
    localStorage.setItem(STORAGE_KEY, t);
    document.cookie = `${COOKIE_NAME}=${t}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    setThemeState(t);
  }, []);

  const toggle = useCallback(() => {
    apply(theme === "dark" ? "light" : "dark");
  }, [apply, theme]);

  const set = useCallback((t: Theme) => apply(t), [apply]);

  const setDesign = useCallback((d: Design) => {
    document.documentElement.setAttribute("data-design", d);
    try { localStorage.setItem(STORAGE_DESIGN, d); } catch {}
    document.cookie = `${COOKIE_DESIGN}=${d}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    setDesignState(d);
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, toggle, set, design, setDesign }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme doit etre utilise dans <ThemeProvider>");
  return ctx;
}
