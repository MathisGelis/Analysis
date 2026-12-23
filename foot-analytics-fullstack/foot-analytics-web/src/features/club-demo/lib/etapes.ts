// src/features/club-demo/lib/etapes.ts
//
// Le fil du rendez-vous : six ecrans en dix minutes, et la phrase a dire a chacun. Fonctions pures.

/** Ce que l'API dit de l'etat de la demonstration (GET /demo). */
export interface ReperesDemo {
  feuilleImportee: boolean;
  prochainMatchId: string;
  adversaireId: string;
}

export interface EtapeDemo {
  id: "import" | "classement" | "effectif" | "prematch" | "tactique" | "direct";
  minute: number;
  titre: string;
  aDire: string;
  href: string;
}

export function etapesDemo(r: Pick<ReperesDemo, "prochainMatchId" | "adversaireId">): EtapeDemo[] {
  return [
    { id: "import", minute: 0, titre: "Déposer une feuille", href: "/import",
      aDire: "Laissez le club cliquer : la feuille de dimanche dernier attend, tout part d'elle." },
    { id: "classement", minute: 2, titre: "La poule à jour", href: "/classement",
      aDire: "Avec cette victoire, Valdoise revient à deux points du premier." },
    { id: "effectif", minute: 3, titre: "Le temps de jeu", href: "/effectif",
      aDire: "Demandez qui joue trop, et qui ne joue pas assez." },
    { id: "prematch", minute: 5, titre: "L'adversaire de dimanche", href: `/rapports/prematch/${r.adversaireId}`,
      aDire: "Sud-Lac a gagné à l'aller, mais encaisse plus d'un but sur deux après l'heure de jeu." },
    { id: "tactique", minute: 7, titre: "La composition", href: "/tactique",
      aDire: "Le blessé est écarté et les joueurs mutés sont comptés." },
    { id: "direct", minute: 9, titre: "Le bord du terrain", href: `/matchs/${r.prochainMatchId}/direct`,
      aDire: "Prêtez le téléphone et laissez saisir un but." },
  ];
}

/** L'etape de la page ouverte, s'il y en a une. */
export const etapeOuverte = (etapes: readonly EtapeDemo[], chemin: string): EtapeDemo | null =>
  etapes.find((e) => chemin === e.href || chemin.startsWith(`${e.href}/`)) ?? null;
