// src/features/fmi/fmi-limites.ts
//
// Lecture des limites d'import FMI et execution bornee du parseur Python.

import { ChildProcess, execFile, ExecFileOptions } from "child_process";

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
    const tuerGroupe = (e?: ChildProcess) => {
      try {
        if (e?.pid) process.kill(-e.pid, "SIGKILL");
        else e?.kill("SIGKILL");
      } catch {
        try {
          e?.kill("SIGKILL");
        } catch {
          /* deja termine */
        }
      }
    };
    const enfant: ChildProcess | undefined = execFile(
      python,
      args,
      { maxBuffer: options.maxBuffer, detached: true } as ExecFileOptions,
      (erreur, stdout, stderr) => {
        arreter();
        if (delaiDepasse) return reject(new DelaiParseurDepasse());
        if (erreur) {
          // Comme util.promisify : stdout/stderr restent sur l'erreur (resumeErreur en tire le type, sans donnee personnelle).
          Object.assign(erreur, { stdout, stderr });
          tuerGroupe(enfant); // un depassement de maxBuffer peut laisser des processus fils vivants
          return reject(erreur);
        }
        resolve({ stdout: String(stdout) });
      },
    );
    etat.minuteur = setTimeout(() => {
      delaiDepasse = true;
      tuerGroupe(enfant);
    }, options.delaiMs);
  });
}
