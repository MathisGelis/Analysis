import { verifierBffSecret } from "@/features/limites/ip-client";

describe("verifierBffSecret", () => {
  const SECRET = "s3cret-value-for-tests-only";

  it("throws in production when BFF_SECRET is missing", () => {
    expect(() => verifierBffSecret({ NODE_ENV: "production" })).toThrow(/BFF_SECRET/);
  });

  it("throws in production when BFF_SECRET is empty", () => {
    expect(() => verifierBffSecret({ NODE_ENV: "production", BFF_SECRET: "" })).toThrow(/BFF_SECRET/);
  });

  it("throws in production when BFF_SECRET is whitespace only", () => {
    expect(() => verifierBffSecret({ NODE_ENV: "production", BFF_SECRET: "   \t " })).toThrow(/BFF_SECRET/);
  });

  it("treats NODE_ENV case-insensitively and ignores surrounding spaces", () => {
    expect(() => verifierBffSecret({ NODE_ENV: " Production " })).toThrow(/BFF_SECRET/);
    expect(() => verifierBffSecret({ NODE_ENV: "PRODUCTION" })).toThrow(/BFF_SECRET/);
  });

  it("passes in production when BFF_SECRET is set", () => {
    expect(verifierBffSecret({ NODE_ENV: "production", BFF_SECRET: SECRET })).toBeUndefined();
  });

  it.each(["development", "test", undefined])("passes without BFF_SECRET when NODE_ENV is %s", (nodeEnv) => {
    expect(verifierBffSecret({ NODE_ENV: nodeEnv })).toBeUndefined();
  });

  it("does not leak the secret value in the error message", () => {
    let message = "";
    try {
      verifierBffSecret({ NODE_ENV: "production", BFF_SECRET: "  " });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toContain("BFF_SECRET");
    expect(message).not.toContain(SECRET);
  });

  it("reads process.env by default", () => {
    const before = { NODE_ENV: process.env.NODE_ENV, BFF_SECRET: process.env.BFF_SECRET };
    try {
      process.env.NODE_ENV = "production";
      delete process.env.BFF_SECRET;
      expect(() => verifierBffSecret()).toThrow(/BFF_SECRET/);
      process.env.BFF_SECRET = SECRET;
      expect(() => verifierBffSecret()).not.toThrow();
    } finally {
      process.env.NODE_ENV = before.NODE_ENV;
      if (before.BFF_SECRET === undefined) delete process.env.BFF_SECRET;
      else process.env.BFF_SECRET = before.BFF_SECRET;
    }
  });
});
