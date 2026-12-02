import { docsActives } from "@/openapi/openapi";

describe("docsActives", () => {
  it("is false for an empty env", () => {
    expect(docsActives({})).toBe(false);
  });

  it.each(["development", "staging", undefined])("is false without ENABLE_API_DOCS when NODE_ENV is %s", (nodeEnv) => {
    expect(docsActives({ NODE_ENV: nodeEnv } as NodeJS.ProcessEnv)).toBe(false);
  });

  it("is false in production even when ENABLE_API_DOCS is true", () => {
    expect(docsActives({ ENABLE_API_DOCS: "true", NODE_ENV: "production" })).toBe(false);
  });

  it.each(["True", "1", ""])("is false for ENABLE_API_DOCS=%j", (value) => {
    expect(docsActives({ ENABLE_API_DOCS: value, NODE_ENV: "development" })).toBe(false);
  });

  it.each(["development", "staging", undefined])("is true with ENABLE_API_DOCS=true when NODE_ENV is %s", (nodeEnv) => {
    expect(docsActives({ ENABLE_API_DOCS: "true", NODE_ENV: nodeEnv } as NodeJS.ProcessEnv)).toBe(true);
  });
});
