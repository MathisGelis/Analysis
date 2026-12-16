// Journal de diagnostic du front, silencieux par defaut : active par NEXT_PUBLIC_DEBUG=1. Les avertissements et erreurs
// reelles passent directement par console.warn / console.error.

const DEBUG = process.env.NEXT_PUBLIC_DEBUG === "1";

export const debug = (...args: unknown[]): void => {
  if (DEBUG) console.debug(...args);
};
