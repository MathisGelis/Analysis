import { describe, expect, it } from "vitest";

import { lignesBilan, nomFichierExport, nomPersonne } from "@/features/droits/lib/droits";

describe("droits des personnes : mise en forme", () => {
  it("le bilan ne garde que ce qui est touche, avec des libelles lisibles", () => {
    expect(lignesBilan({ fiche: 1, blessures: 0, seances: 2, inconnu: 3 })).toEqual([
      { cle: "fiche", libelle: "Fiche du joueur", nombre: 1 },
      { cle: "seances", libelle: "Séances (présences)", nombre: 2 },
      { cle: "inconnu", libelle: "inconnu", nombre: 3 },
    ]);
    expect(lignesBilan({ fiche: 0 })).toEqual([]);
  });
  it("le fichier d'export ne porte aucun nom de personne", () => {
    expect(nomFichierExport("joueurs", "abcdef12-3456", new Date("2026-12-17T10:00:00Z"))).toBe("export-joueur-abcdef12-2026-12-17.json");
    expect(nomFichierExport("comptes", "zz", new Date("2026-01-02T00:00:00Z"))).toBe("export-compte-zz-2026-01-02.json");
  });
  it("nom complet sans prénom manquant", () => {
    expect(nomPersonne({ nom: "MARTIN", prenom: "Lucas" })).toBe("Lucas MARTIN");
    expect(nomPersonne({ nom: "MARTIN", prenom: null })).toBe("MARTIN");
  });
});
