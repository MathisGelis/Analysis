import * as fs from "fs";
import * as path from "path";

/**
 * Contract guard on the committed OpenAPI document. Reads openapi.json only.
 * Freshness against the generated document is enforced by `npm run openapi:check`
 * (CI and checks.sh), not here. The lower bounds (92 paths / 131 operations) were
 * refreshed against the current openapi.json.
 * Set OPENAPI_FILE to point the test at another copy (used to prove failures).
 */
const FILE = process.env.OPENAPI_FILE ?? path.resolve(__dirname, "..", "openapi.json");
const raw = fs.readFileSync(FILE, "utf8");
const doc = JSON.parse(raw);

const METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"];
type Op = { method: string; route: string; op: any };
const ops: Op[] = [];
for (const [route, item] of Object.entries<any>(doc.paths ?? {})) {
  for (const method of Object.keys(item)) {
    if (METHODS.includes(method)) ops.push({ method, route, op: item[method] });
  }
}
const label = (o: Op) => `${o.method.toUpperCase()} ${o.route}`;

// The /saisie routes are the guest entry of a live match: they carry no account bearer, but every one of them except
// `ouvrir` (which consumes the single-use link token) is behind InvitationGuard, and the guest only sees one match.
const PUBLIC = [
  "GET /health",
  "POST /auth/activation",
  "POST /auth/activation/lire",
  "POST /auth/login",
  "POST /auth/logout",
  "POST /auth/refresh",
  "POST /saisie/ouvrir",
  "GET /saisie/etat",
  "PUT /saisie/evenements/{id}",
  "DELETE /saisie/evenements/{id}",
  "POST /saisie/chrono",
].sort();

function collectRefs(node: any, schemas: Record<string, any>, seen: Set<string>, out: any[]) {
  if (!node || typeof node !== "object") return;
  if (typeof node.$ref === "string") {
    const name = node.$ref.replace("#/components/schemas/", "");
    if (seen.has(name)) return;
    seen.add(name);
    out.push({ name, schema: schemas[name] });
    collectRefs(schemas[name], schemas, seen, out);
    return;
  }
  for (const v of Object.values(node)) collectRefs(v, schemas, seen, out);
}

describe("openapi.json contract", () => {
  it("is a valid OpenAPI 3 document with info and a non-empty paths object", () => {
    expect(doc.openapi).toMatch(/^3\.\d+\.\d+$/);
    expect(typeof doc.info.title).toBe("string");
    expect(doc.info.title.length).toBeGreaterThan(0);
    expect(typeof doc.info.version).toBe("string");
    expect(typeof doc.paths).toBe("object");
    expect(Object.keys(doc.paths).length).toBeGreaterThan(0);
    expect(doc.components.securitySchemes.bearer).toMatchObject({ type: "http", scheme: "bearer" });
  });

  it("does not lose routes: at least 92 paths and 131 operations", () => {
    expect(Object.keys(doc.paths).length).toBeGreaterThanOrEqual(92);
    expect(ops.length).toBeGreaterThanOrEqual(131);
  });

  it("uses root-relative paths with no servers entry (the /api prefix is not part of the document)", () => {
    for (const p of Object.keys(doc.paths)) expect(p.startsWith("/")).toBe(true);
    expect(doc.servers ?? []).toEqual([]);
  });

  it("gives every operation a unique operationId", () => {
    const ids = ops.map((o) => o.op.operationId);
    expect(ids.every((i) => typeof i === "string" && i.length > 0)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("declares at least one response per operation and a body for every 2xx except 204", () => {
    const problems: string[] = [];
    for (const o of ops) {
      const responses = o.op.responses ?? {};
      const success = Object.keys(responses).filter((c) => /^2\d\d$/.test(c));
      if (success.length === 0) problems.push(`${label(o)}: no 2xx response`);
      for (const code of success) {
        if (code === "204") continue;
        const content = responses[code].content;
        const schema = content?.["application/json"]?.schema ?? Object.values<any>(content ?? {})[0]?.schema;
        if (!schema || Object.keys(schema).length === 0) problems.push(`${label(o)} ${code}: empty schema`);
      }
    }
    expect(problems).toEqual([]);
  });

  it("requires bearer auth everywhere except exactly the public routes", () => {
    const isPublic = (o: Op) => Array.isArray(o.op.security) && o.op.security.length === 0;
    const open = ops.filter(isPublic).map(label).sort();
    expect(open).toEqual(PUBLIC);
    for (const o of ops.filter((x) => !isPublic(x))) {
      expect({ route: label(o), security: o.op.security }).toEqual({
        route: label(o),
        security: [{ bearer: [] }],
      });
    }
  });

  it("never exposes password hashes or password fields in response schemas", () => {
    const schemas = doc.components.schemas;
    const reached: any[] = [];
    const seen = new Set<string>();
    for (const o of ops) collectRefs(o.op.responses, schemas, seen, reached);
    expect(reached.length).toBeGreaterThan(0);
    const forbidden = /^(passwordHash|password|motDePasse)$/i;
    const leaks: string[] = [];
    const walk = (node: any, where: string) => {
      if (!node || typeof node !== "object") return;
      for (const [k, v] of Object.entries<any>(node.properties ?? {})) {
        if (forbidden.test(k)) leaks.push(`${where}.${k}`);
        walk(v, `${where}.${k}`);
      }
      walk(node.items, where);
    };
    for (const r of reached) walk(r.schema, r.name);
    for (const o of ops) {
      const inline = JSON.stringify(o.op.responses);
      for (const f of ["passwordHash", "motDePasse"]) {
        if (inline.includes(`"${f}"`)) leaks.push(`${label(o)} inline ${f}`);
      }
    }
    expect(leaks).toEqual([]);
  });

  it("keeps paths sorted deterministically", () => {
    const keys = Object.keys(doc.paths);
    expect(keys).toEqual([...keys].sort());
  });
});
