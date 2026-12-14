import { describe, expect, it } from "vitest";

import { ApiError, erreurApi, messageApi } from "@/shared/lib/api";

describe("messageApi", () => {
  it("renvoie la raison donnée par l'API", () => {
    const e = new ApiError(409, "/matchs", { message: "Ce match est déjà programme a cette date", statusCode: 409 });
    expect(messageApi(e)).toBe("Ce match est déjà programme a cette date");
  });

  it("assemble les messages de validation", () => {
    const e = new ApiError(400, "/matchs", { message: ["clubDom doit être une chaine", "clubExt doit être une chaine"] });
    expect(messageApi(e)).toBe("clubDom doit être une chaine ; clubExt doit être une chaine");
  });

  it("l'erreur porte elle-même la raison : un refus 403 s'explique partout ou on affiche e.message", () => {
    const e = new ApiError(403, "/matchs/abc", { message: "Ce match ne concerne pas ton club.", statusCode: 403 });
    expect(e.message).toBe("Ce match ne concerne pas ton club.");
    expect([e.statut, e.chemin]).toEqual([403, "/matchs/abc"]);
    expect(new ApiError(400, "/matchs", { message: ["a", "b"] }).message).toBe("a ; b");
  });

  it("sans raison dans le corps : message technique, puis valeur par défaut", () => {
    expect(messageApi(new ApiError(500, "/matchs", null))).toBe("API 500 sur /matchs");
    expect(new ApiError(403, "/matchs/abc", { statusCode: 403 }).message).toBe("API 403 sur /matchs/abc");
    expect(messageApi(new Error("reseau coupe"))).toBe("reseau coupe");
    expect(messageApi(undefined, "Erreur inconnue")).toBe("Erreur inconnue");
  });
});

describe("erreurApi (refus d'un envoi de fichier)", () => {
  const corps = '{"message":"FMI invalide ou illisible : score manquant. Aucun match n\'a ete cree.","error":"Bad Request","statusCode":400}'.replace("\\'", "'");

  it("le message est la raison de l'API, jamais le JSON brut ni « echoue (400) »", () => {
    const e = erreurApi(400, "/fmi/import?recompute=false", corps);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.message).toBe("FMI invalide ou illisible : score manquant. Aucun match n'a ete cree.");
    expect(e.message).not.toMatch(/echoue|statusCode|\{/);
    expect([e.statut, e.chemin]).toEqual([400, "/fmi/import?recompute=false"]);
  });

  it("un corps qui n'est pas du JSON (page d'erreur d'un relais) : message technique, pas le HTML", () => {
    const e = erreurApi(502, "/fmi/import", "<html>Bad gateway</html>");
    expect(e.message).toBe("API 502 sur /fmi/import");
    expect(e.corps).toBeNull();
  });
});
