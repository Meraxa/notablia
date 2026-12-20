// Who calls the source function (SRC-1): a user's JWT from one of notablia's
// backends, checked against that backend's keys.
// docs/architecture/sources.md, "The source function"
import { createRemoteJWKSet, decodeJwt, type JWTVerifyGetKey, jwtVerify } from "jose";

export interface Caller {
  /** The user's ID (`sub`), as `auth.uid()` returns it. */
  userId: string;
  /** The backend that issued the token, and the one to write to. */
  backend: string;
}

/**
 * Matches origins against patterns: an exact origin such as
 * `https://abc.example.com`, or one with a `*` for part of one host label,
 * such as `https://*--app.example.com`. The `*` stands for letters, digits
 * and single hyphens, never `--` or a dot, so `https://*--app.example.com`
 * doesn't match `https://x--evil--app.example.com`. Used for the backends
 * the function serves (SRC-1) and the app origins it answers (CORS).
 */
export function originMatcher(patterns: readonly string[]): (origin: string) => boolean {
  const expressions = patterns.map((pattern) => {
    const escaped = pattern
      .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
      .replace(/\*/g, "[a-z0-9]+(?:-[a-z0-9]+)*");
    return new RegExp(`^${escaped}$`);
  });
  return (origin) => expressions.some((expression) => expression.test(origin));
}

/**
 * The backend of a preview's branch for `/mcp/<branch>` (MCP-9): the first
 * backend pattern with one `*`, which the branch fills in, such as
 * `https://pr-117-kivs--notablia.backend.amplify.app` for `pr-117-kivs`.
 */
export function branchBackend(patterns: readonly string[], branch: string): string | undefined {
  for (const pattern of patterns) {
    if (pattern.split("*").length !== 2) continue;
    const backend = pattern.replace("*", branch);
    if (originMatcher([pattern])(backend)) return backend;
  }
  return undefined;
}
export interface TokenVerifier {
  verify(authorization: string | null | undefined): Promise<Caller | undefined>;
}

/** Checks tokens from the backends `isBackend` accepts; keys are fetched once per backend. */
export function tokenVerifier(
  isBackend: (origin: string) => boolean,
  keysFor: (backend: string) => JWTVerifyGetKey = (backend) =>
    createRemoteJWKSet(new URL("/auth/jwks", backend)),
): TokenVerifier {
  const keys = new Map<string, JWTVerifyGetKey>();
  return {
    async verify(authorization) {
      const token = /^Bearer (\S+)$/i.exec(authorization ?? "")?.[1];
      if (!token) return;
      let issuer: string;
      try {
        const claimed = decodeJwt(token).iss;
        if (typeof claimed !== "string") return;
        issuer = claimed;
      } catch {
        return;
      }
      // The issuer is checked before its keys are fetched, so a token can't
      // make the function fetch from an address of its choosing.
      let origin: string;
      try {
        origin = new URL(issuer).origin;
      } catch {
        return;
      }
      if (origin !== issuer.replace(/\/$/, "") || !isBackend(origin)) return;
      let getKey = keys.get(origin);
      if (!getKey) {
        getKey = keysFor(origin);
        keys.set(origin, getKey);
      }
      try {
        const { payload } = await jwtVerify(token, getKey, {
          issuer,
          audience: issuer,
          algorithms: ["ES256"],
          // jose checks `exp` only when a token has one; SRC-1 needs it.
          requiredClaims: ["exp", "sub"],
        });
        if (typeof payload.sub !== "string" || payload.sub.length === 0) return;
        if (payload.role !== "authenticated") return;
        return { userId: payload.sub, backend: origin };
      } catch {
        return;
      }
    },
  };
}
