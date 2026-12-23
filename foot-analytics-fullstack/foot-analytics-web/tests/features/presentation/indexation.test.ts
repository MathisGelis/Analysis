import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import nextConfig, { indexationPublique } from "../../../next.config.mjs";
import { adresseDuSite } from "@/features/presentation/lib/site";

describe("moteurs de recherche", () => {
  it("tout est « noindex », puis la seule page commerciale est ouverte", async () => {
    const regles = await nextConfig.headers!();
    const robots = regles.flatMap((r) => r.headers.filter((h) => h.key === "X-Robots-Tag").map((h) => [r.source, h.value]));
    expect(robots).toEqual([["/:path*", "noindex, nofollow, noarchive"], ["/presentation", "index, follow"]]);
  });

  it("ni un aperçu de branche Vercel, ni le site de démonstration ne sont ouverts", () => {
    expect(indexationPublique("preview")).toEqual([]);
    expect(indexationPublique("production", "true")).toEqual([]);
    expect(indexationPublique("production")).toHaveLength(1);
  });

  it("robots.txt n'autorise que la page, son image et ses fichiers", () => {
    const lignes = readFileSync(path.resolve(__dirname, "../../../public/robots.txt"), "utf8").split("\n").filter((l) => /^(Allow|Disallow)/.test(l));
    expect(lignes).toEqual(["Allow: /presentation$", "Allow: /assets/", "Allow: /_next/static/", "Disallow: /"]);
  });
});

describe("adresse du site", () => {
  it("prend le nom de domaine, puis l'adresse Vercel, puis le poste local", () => {
    const vercel = { VERCEL_PROJECT_PRODUCTION_URL: "exemple.vercel.app" };
    expect(adresseDuSite({ SITE_URL: "https://www.exemple.test", ...vercel }).href).toBe("https://www.exemple.test/");
    expect(adresseDuSite(vercel).href).toBe("https://exemple.vercel.app/");
    expect(adresseDuSite({ SITE_URL: "www.exemple.test", ...vercel }).href).toBe("https://exemple.vercel.app/");
    expect(adresseDuSite({}).href).toBe("http://localhost:3000/");
  });
});
