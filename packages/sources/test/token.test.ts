import { createLocalJWKSet, exportJWK, generateKeyPair, type JWK, SignJWT } from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { branchBackend, originMatcher, tokenVerifier } from "../src/index.ts";

const BACKEND = "https://abc.backend.example";
const OTHER = "https://evil.example";

let privateKey: CryptoKey;
let jwk: JWK;
let strangerKey: CryptoKey;

beforeAll(async () => {
  const pair = await generateKeyPair("ES256");
  privateKey = pair.privateKey;
  jwk = { ...(await exportJWK(pair.publicKey)), kid: "k1", alg: "ES256" };
  strangerKey = (await generateKeyPair("ES256")).privateKey;
});

const fetched: string[] = [];
const verifier = () =>
  tokenVerifier(originMatcher([BACKEND, "https://*.preview.example"]), (backend) => {
    fetched.push(backend);
    return createLocalJWKSet({ keys: [jwk] });
  });

async function token(
  claims: Record<string, unknown> = {},
  {
    key = privateKey,
    issuer = BACKEND,
    expires = "15m" as string | null,
  }: { key?: CryptoKey; issuer?: string; expires?: string | null } = {},
) {
  const jwt = new SignJWT({ role: "authenticated", ...claims })
    .setProtectedHeader({ alg: "ES256", kid: "k1" })
    .setSubject("user-1")
    .setIssuer(issuer)
    .setAudience(issuer)
    .setIssuedAt();
  if (expires !== null) jwt.setExpirationTime(expires);
  return jwt.sign(key);
}

describe("SRC-1: who may call", () => {
  it("accepts a valid user token and names the user and backend", async () => {
    expect(await verifier().verify(`Bearer ${await token()}`)).toEqual({
      userId: "user-1",
      backend: BACKEND,
    });
  });

  it("refuses a missing or malformed header", async () => {
    const v = verifier();
    for (const header of [null, undefined, "", "Bearer", "Basic abc", "Bearer not.a.jwt"]) {
      expect(await v.verify(header), String(header)).toBeUndefined();
    }
  });

  it("refuses an expired token", async () => {
    const expired = await token({}, { expires: "-1m" });
    expect(await verifier().verify(`Bearer ${expired}`)).toBeUndefined();
  });

  it("refuses a token without an expiry", async () => {
    const endless = await token({}, { expires: null });
    expect(await verifier().verify(`Bearer ${endless}`)).toBeUndefined();
  });

  it("refuses a token signed with another key", async () => {
    const forged = await token({}, { key: strangerKey });
    expect(await verifier().verify(`Bearer ${forged}`)).toBeUndefined();
  });

  it("refuses a token from a backend it doesn't serve, without fetching its keys", async () => {
    fetched.length = 0;
    const foreign = await token({}, { issuer: OTHER });
    expect(await verifier().verify(`Bearer ${foreign}`)).toBeUndefined();
    expect(fetched).toEqual([]);
  });

  it("refuses a token for another audience", async () => {
    const wrong = await new SignJWT({ role: "authenticated" })
      .setProtectedHeader({ alg: "ES256", kid: "k1" })
      .setSubject("user-1")
      .setIssuer(BACKEND)
      .setAudience("https://other.example")
      .setExpirationTime("15m")
      .sign(privateKey);
    expect(await verifier().verify(`Bearer ${wrong}`)).toBeUndefined();
  });

  it("refuses a token without the authenticated role", async () => {
    const anon = await token({ role: "anon" });
    expect(await verifier().verify(`Bearer ${anon}`)).toBeUndefined();
  });

  it("matches Amplify's branch hosts without matching another app's", () => {
    const matches = originMatcher(["https://*--notablia.backend.amplify.app"]);
    expect(matches("https://prod--notablia.backend.amplify.app")).toBe(true);
    expect(matches("https://pr-27-t5nn--notablia.backend.amplify.app")).toBe(true);
    expect(matches("https://prod--evil--notablia.backend.amplify.app")).toBe(false);
    expect(matches("https://prod--notablia-evil.backend.amplify.app")).toBe(false);
    expect(matches("https://prod--notablia.backend.amplify.app.evil.example")).toBe(false);
    expect(matches("https://-x--notablia.backend.amplify.app")).toBe(false);
  });

  it("matches preview backends by one host label", () => {
    const matches = originMatcher(["https://*.preview.example"]);
    expect(matches("https://pr-12.preview.example")).toBe(true);
    expect(matches("https://a.b.preview.example")).toBe(false);
    expect(matches("https://preview.example")).toBe(false);
    expect(matches("http://pr-12.preview.example")).toBe(false);
  });

  it("MCP-9: names a preview's backend by its branch, only within the patterns", () => {
    const patterns = ["http://localhost:3001", "https://*--notablia.backend.amplify.app"];
    expect(branchBackend(patterns, "pr-117-kivs")).toBe(
      "https://pr-117-kivs--notablia.backend.amplify.app",
    );
    expect(branchBackend(patterns, "x--evil")).toBeUndefined();
    expect(branchBackend(patterns, "a.b")).toBeUndefined();
    expect(branchBackend(["http://localhost:3001"], "prod")).toBeUndefined();
  });
});
