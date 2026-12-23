// src/common/un-a-la-fois.ts
//
// Fait passer des travaux l'un apres l'autre, dans l'ordre des demandes ; l'echec de l'un ne bloque pas les suivants. En memoire,
// donc pour UNE SEULE instance d'API (comme la file d'ecriture des imports). Un travail ne doit jamais rappeler sa propre file.

export function unALaFois(): <T>(travail: () => Promise<T>) => Promise<T> {
  let file: Promise<unknown> = Promise.resolve();
  return (travail) => {
    const execution = file.then(travail);
    file = execution.catch(() => undefined);
    return execution;
  };
}
