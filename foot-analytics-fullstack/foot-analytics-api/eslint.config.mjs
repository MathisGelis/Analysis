// ESLint 9 (configuration "flat") pour l'API NestJS : typescript-eslint "recommended" sans analyse de types (rapide).
//
// Le code existant n'a jamais ete lint : les regles qui y echouent sont abaissees en "warn" ou coupees ci-dessous,
// pour que `npm run lint` passe sans refactor. On les resserrera au fil de l'eau.

import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/**", "node_modules/**", "coverage/**", "parser/**", "*.sqlite"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["src/**/*.ts", "test/**/*.ts"],
    languageOptions: { globals: { ...globals.node, ...globals.jest } },
    rules: {
      // Relaxees : echouent sur le code existant (261 `any`, 8 variables inutilisees, 4 echappements inutiles).
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "no-useless-escape": "warn",
    },
  },
  {
    files: ["*.js", "*.mjs"],
    languageOptions: { globals: globals.node },
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
);
