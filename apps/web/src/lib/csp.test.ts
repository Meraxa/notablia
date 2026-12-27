import { describe, expect, it } from "vitest";
import { contentSecurityPolicy } from "./csp";

/** The policy as a map from directive to its values. */
function parse(policy: string): Map<string, string[]> {
  return new Map(
    policy.split("; ").map((directive) => {
      const [name = "", ...values] = directive.split(" ");
      return [name, values];
    }),
  );
}

const BACKEND = "https://abc123.backend.example";
const SOURCES = "https://xyz.lambda-url.eu-west-1.on.aws/";

describe("APP-9: the Content Security Policy", () => {
  it("runs only the app's own scripts", () => {
    const policy = parse(contentSecurityPolicy([BACKEND]));
    expect(policy.get("script-src")).toEqual(["'self'"]);
    expect(policy.get("default-src")).toEqual(["'none'"]);
    expect(policy.get("worker-src")).toEqual(["'self'"]);
  });

  it("connects only to the app, its backend and the source function", () => {
    const policy = parse(contentSecurityPolicy([`${BACKEND}/`, SOURCES, BACKEND]));
    expect(policy.get("connect-src")).toEqual([
      "'self'",
      BACKEND,
      "https://xyz.lambda-url.eu-west-1.on.aws",
    ]);
  });

  it("loads images and fonts only from the app, and pictures from the device (MEDIA-12)", () => {
    const policy = parse(contentSecurityPolicy([BACKEND]));
    expect(policy.get("img-src")).toEqual(["'self'", "data:", "blob:"]);
    expect(policy.get("font-src")).toEqual(["'self'", "data:"]);
  });

  it("plays sounds only from the device (MEDIA-12)", () => {
    const policy = parse(contentSecurityPolicy([BACKEND, SOURCES]));
    expect(policy.get("media-src")).toEqual(["blob:"]);
  });

  it("allows no <base> and no form posts", () => {
    const policy = parse(contentSecurityPolicy([BACKEND]));
    expect(policy.get("base-uri")).toEqual(["'none'"]);
    expect(policy.get("form-action")).toEqual(["'none'"]);
  });

  it("leaves out addresses a build doesn't set, and refuses an invalid one", () => {
    expect(parse(contentSecurityPolicy([undefined, ""])).get("connect-src")).toEqual(["'self'"]);
    expect(() => contentSecurityPolicy(["not an address"])).toThrow();
  });
});
