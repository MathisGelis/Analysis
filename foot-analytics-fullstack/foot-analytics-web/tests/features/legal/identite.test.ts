import { describe, expect, it } from "vitest";

import { identiteEditeur, manquantes } from "@/features/legal/lib/identite";

describe("identite de l'editeur", () => {
  it("lit les variables, ignore les valeurs vides, liste ce qui manque", () => {
    const i = identiteEditeur({ LEGAL_EDITEUR_NOM: " Exemple ", LEGAL_CONTACT_RGPD: "rgpd@exemple.test", LEGAL_EDITEUR_ADRESSE: "  " });
    expect(i.nom).toBe("Exemple");
    expect(i.contactRgpd).toBe("rgpd@exemple.test");
    expect(i.adresse).toBeNull();
    expect(manquantes(i)).toEqual(["forme", "adresse", "immatriculation", "directeurPublication"]);
    expect(manquantes(identiteEditeur({}))).toHaveLength(6);
  });
});
