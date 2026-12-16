import type { Config } from "tailwindcss";

/**
 * Theme "Soiree de match" : bleu nuit + accent violet, deux modes. Toutes les couleurs sont des CSS variables de globals.css ;
 * le switch dark/light repointe ces variables via `data-theme` sur <html> (pas de `darkMode` Tailwind, pas de classes `dark:`).
 */
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        panel:      "rgb(var(--surface) / <alpha-value>)",
        panel2:     "rgb(var(--surface-2) / <alpha-value>)",
        panel3:     "rgb(var(--surface-3) / <alpha-value>)",
        line:       "rgb(var(--line) / <alpha-value>)",
        line2:      "rgb(var(--line-strong) / <alpha-value>)",

        ink:        "rgb(var(--ink) / <alpha-value>)",
        muted:      "rgb(var(--muted) / <alpha-value>)",
        faint:      "rgb(var(--faint) / <alpha-value>)",

        accent:       "rgb(var(--accent) / <alpha-value>)",
        accentdim:    "rgb(var(--accent-dim) / <alpha-value>)",
        accentdeep:   "rgb(var(--accent-deep) / <alpha-value>)",
        accentstrong: "rgb(var(--accent-strong) / <alpha-value>)",
        accent2:      "rgb(var(--accent-2) / <alpha-value>)",

        sky:        "rgb(var(--sky) / <alpha-value>)",
        amber:      "rgb(var(--amber) / <alpha-value>)",
        danger:     "rgb(var(--danger) / <alpha-value>)",

        win:        "rgb(var(--win) / <alpha-value>)",
        draw:       "rgb(var(--draw) / <alpha-value>)",
        loss:       "rgb(var(--loss) / <alpha-value>)",
      },
      fontFamily: {
        display: ['"Bricolage Grotesque Variable"', '"Instrument Sans Variable"', "ui-sans-serif", "system-ui", "sans-serif"],
        body:    ['"Instrument Sans Variable"', "ui-sans-serif", "system-ui", "sans-serif"],
        mono:    ['"JetBrains Mono Variable"', "ui-monospace", "monospace"],
      },
      borderRadius: {
        xl2: "14px",
        xl3: "18px",
        xl4: "24px",
      },
      boxShadow: {
        panel: "var(--shadow-panel)",
        pop:   "var(--shadow-pop)",
        glow:  "var(--glow-accent)",
      },
      transitionTimingFunction: {
        smooth: "cubic-bezier(.2,.8,.2,1)",
      },
    },
  },
  plugins: [],
};
export default config;
