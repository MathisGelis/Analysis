// src/features/fmi/fmi-limites.ts
//
// Lecture des limites d'import FMI et execution bornee du parseur Python.

import { execFile, ExecFileOptions } from "child_process";

/** Entier strictement positif (nombre ou chaine), sinon la valeur par defaut. */
export function entierPositif(valeur: unknown, defaut: number): number {
  const n = Number(valeur);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : defaut;
}

export class DelaiParseurDepasse extends Error {
  constructor() {
    super("Delai du parseur depasse");
    this.name = "DelaiParseurDepasse";
  }
}

/**
 * Lance le parseur dans son propre groupe de processus. Au bout de `delaiMs`, tout le groupe est tue (le mode --batch
 * du parseur demarre des processus fils) et DelaiParseurDepasse est levee. Le minuteur est toujours arrete.
 */
export function executerParseur(
  python: string,
  args: string[],
  options: { maxBuffer: number; delaiMs: number },
): Promise<{ stdout: string }> {
  return new Promise((resolve, reject) => {
    let delaiDepasse = false;
    const etat: { minuteur?: NodeJS.Timeout } = {};
    const arreter = () => {
      if (etat.minuteur) clearTimeout(etat.minuteur);
    };
    const enfant = execFile(python, args, { maxBuffer: options.maxBuffer, detached: true } as ExecFileOptions, (erreur, stdout) => {
      arreter();
      if (delaiDepasse) return reject(new DelaiParseurDepasse());
      if (erreur) return reject(erreur);
      resolve({ stdout: String(stdout) });
    });
    etat.minuteur = setTimeout(() => {
      delaiDepasse = true;
      try {
        if (enfant?.pid) process.kill(-enfant.pid, "SIGKILL");
        else enfant?.kill("SIGKILL");
      } catch {
        try {
          enfant?.kill("SIGKILL");
        } catch {
          /* deja termine */
        }
      }
    }, options.delaiMs);
  });
}
