// Fair-play points: weighted total and points lost in the standings (pure functions).

import { pointsPerdus, totalSanctions } from "@/features/fair-play/calcul-fair-play";

describe("fair-play points: total", () => {
  it("weights each suspension length (x2, x4, x5, x6, x8, x10)", () => {
    expect(totalSanctions([1, 0, 0, 0, 0, 0])).toBe(2);
    expect(totalSanctions([0, 1, 0, 0, 0, 0])).toBe(4);
    expect(totalSanctions([0, 0, 1, 0, 0, 0])).toBe(5);
    expect(totalSanctions([0, 0, 0, 1, 0, 0])).toBe(6);
    expect(totalSanctions([0, 0, 0, 0, 1, 0])).toBe(8);
    expect(totalSanctions([0, 0, 0, 0, 0, 1])).toBe(10);
  });

  it("matches the spreadsheet rows", () => {
    expect(totalSanctions([3, 1, 0, 0, 0, 0])).toBe(10);
    expect(totalSanctions([5, 0, 1, 1, 0, 0])).toBe(21);
    expect(totalSanctions([2, 0, 2, 0, 0, 0])).toBe(14);
    expect(totalSanctions([2, 0, 0, 0, 1, 0])).toBe(12);
  });

  it("reads missing or invalid counts as 0", () => {
    expect(totalSanctions([])).toBe(0);
    expect(totalSanctions([2, Number.NaN, -3])).toBe(4);
  });
});

describe("fair-play points: points lost", () => {
  it("loses nothing below 38", () => {
    expect(pointsPerdus(0)).toBe(0);
    expect(pointsPerdus(37)).toBe(0);
  });

  it("follows the spreadsheet bands: 38-42 = 1, 43-47 = 2, 48-52 = 3", () => {
    expect([38, 42].map(pointsPerdus)).toEqual([1, 1]);
    expect([43, 47].map(pointsPerdus)).toEqual([2, 2]);
    expect([48, 52].map(pointsPerdus)).toEqual([3, 3]);
  });

  it("goes on past 52: one more point per band of 5", () => {
    expect([53, 57].map(pointsPerdus)).toEqual([4, 4]);
    expect(pointsPerdus(58)).toBe(5);
    expect(pointsPerdus(100)).toBe(13);
  });
});
