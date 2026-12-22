import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { etatJoueur } from "@/features/joueurs/lib/vues-effectif";
import { Cartons } from "@/shared/ui/FaitsMatch";

describe("Cartons", () => {
  const compter = (html: string, classe: string) => html.split(classe).length - 1;
  it("dessine un rectangle par carton et le dit aux lecteurs d'ecran", () => {
    const html = renderToStaticMarkup(<Cartons jaunes={2} rouges={1} />);
    expect(compter(html, "carton-jaune")).toBe(2);
    expect(compter(html, "carton-rouge")).toBe(1);
    expect(html).toContain('aria-label="Cartons : 2 jaunes, 1 rouge"');
  });
  it("au-dela de quatre : un rectangle et le nombre ; aucun : un tiret", () => {
    const html = renderToStaticMarkup(<Cartons jaunes={7} rouges={0} />);
    expect(compter(html, "carton-jaune")).toBe(1);
    expect(html).toContain(">7<");
    expect(renderToStaticMarkup(<Cartons jaunes={0} rouges={0} />)).toContain("Aucun carton");
  });
});

describe("etatJoueur", () => {
  it("suspendu d'abord, puis blesse avec sa date de retour, en reprise, disponible", () => {
    const b = [{ joueurId: "a", statut: "Indisponible", retourEstime: "2027-01-20" }, { joueurId: "b", statut: "Reprise" }];
    expect(etatJoueur({ id: "a", suspendu: true }, b).libelle).toBe("Suspendu");
    expect(etatJoueur({ id: "a" }, b)).toEqual({ disponible: false, libelle: "Blessé, retour le 20/01" });
    expect(etatJoueur({ id: "b" }, b)).toEqual({ disponible: true, libelle: "En reprise" });
    expect(etatJoueur({ id: "c" }, b)).toEqual({ disponible: true, libelle: "Disponible" });
  });
});
