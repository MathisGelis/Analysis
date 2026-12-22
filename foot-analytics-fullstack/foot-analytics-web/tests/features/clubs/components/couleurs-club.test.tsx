// tests/features/clubs/components/couleurs-club.test.tsx
//
// L'ecusson et le maillot prennent les couleurs du club quand elles sont connues, celles du theme sinon.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ClubBadge } from "@/features/clubs/components/ClubBadge";
import { Maillot } from "@/features/clubs/components/Maillot";
import { ClubsProvider } from "@/features/clubs/lib/clubs-context";
import type { Club } from "@/shared/lib/types";

const club = (o: Partial<Club>): Club => ({ id: "c1", nom: "Olympique Valdoise", abbr: "VAL", couleur: "#b6f24a", ...o });
const rendre = (c: Club, el: React.ReactNode) => renderToStaticMarkup(<ClubsProvider clubs={[c]}>{el}</ClubsProvider>);

describe("ecusson", () => {
  it("deux couleurs connues : aplat de la premiere, bord de la seconde, initiales lisibles", () => {
    const html = rendre(club({ couleur: "#174987", couleur2: "#c62a37" }), <ClubBadge clubId="c1" />);
    expect(html).toContain('fill="#174987"');
    expect(html).toContain('stroke="#c62a37"');
    expect(html).toMatch(/<text[^>]*fill="#FFFFFF"/);          // rouge sur bleu marine ne se lirait pas
  });
  it("les initiales prennent la seconde couleur quand elle contraste assez", () => {
    expect(rendre(club({ couleur: "#111111", couleur2: "#facc15" }), <ClubBadge clubId="c1" />)).toMatch(/<text[^>]*fill="#facc15"/);
  });
  it("couleur par defaut : teinte du theme, aucune couleur en dur", () => {
    expect(rendre(club({ couleur2: "#c62a37" }), <ClubBadge clubId="c1" />)).not.toMatch(/#[0-9a-f]{6}/i);
  });
});

describe("maillot", () => {
  it("corps de la premiere couleur, col et manches de la seconde", () => {
    const html = rendre(club({ couleur: "#174987", couleur2: "#c62a37" }), <Maillot clubId="c1" numero={9} />);
    expect(html).toContain('fill="#174987"');
    expect(html).toContain('stroke="#c62a37"');
    expect(html).toContain('fill="#c62a37"');
  });
  it("le gardien garde sa couleur a part", () => {
    const html = rendre(club({ couleur: "#174987", couleur2: "#c62a37" }), <Maillot clubId="c1" numero={1} gardien />);
    expect(html).not.toContain("#174987");
    expect(html).not.toContain("#c62a37");
  });
});
