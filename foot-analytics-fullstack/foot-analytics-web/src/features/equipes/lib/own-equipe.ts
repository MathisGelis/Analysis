// Identifiant de l'equipe "propre" actuellement selectionnee dans la sidebar.

import { cookies } from "next/headers";

/**
 * Equipe designee par le cookie, droits NON verifies ici : le middleware valide la selection parmi les equipes
 * autorisees et reecrit le cookie. Ne pas la remplacer par `equipeIds[0]` : ce serait une equipe d'une AUTRE saison
 * des que l'equipe consultee est un clone ou une equipe renommee.
 */
export async function getOwnEquipeIdServer(): Promise<string | null> {
  return (await cookies()).get("ownEquipeId")?.value ?? null;
}

export async function getOwnSaisonIdServer(): Promise<string | null> {
  return (await cookies()).get("ownSaisonId")?.value ?? null;
}
