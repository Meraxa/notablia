import { describe, expect, it } from "vitest";
import { signInFailure, withoutSignInFailure } from "./auth";
import { SIGN_IN_FAILED_PARAM, withErrorCallback } from "./backend";

const app = "https://notablia.dev";

describe("signInFailure", () => {
  it("reads a cancel at Google (ACC-4)", () => {
    expect(signInFailure(new URL(`${app}/?${SIGN_IN_FAILED_PARAM}&error=access_denied`))).toBe(
      "cancelled",
    );
  });

  it("reads any other error as a failure (ACC-5)", () => {
    for (const error of ["server_error", "state_mismatch", ""]) {
      expect(signInFailure(new URL(`${app}/?${SIGN_IN_FAILED_PARAM}&error=${error}`))).toBe(
        "failed",
      );
    }
  });

  it("ignores an address without the marker", () => {
    expect(signInFailure(new URL(`${app}/`))).toBeNull();
    expect(signInFailure(new URL(`${app}/?error=access_denied`))).toBeNull();
  });
});

describe("withoutSignInFailure", () => {
  it("removes the markers and keeps everything else", () => {
    const url = new URL(`${app}/path?${SIGN_IN_FAILED_PARAM}&error=x&error_description=y&keep=1#h`);
    expect(withoutSignInFailure(url).href).toBe(`${app}/path?keep=1#h`);
  });
});

describe("withErrorCallback", () => {
  const start = `${app.replace("notablia.dev", "backend.example")}/auth/sign-in/social`;

  it("adds the error callback to the request that starts a social sign-in", () => {
    const init = withErrorCallback(
      start,
      { method: "POST", body: JSON.stringify({ provider: "google", callbackURL: `${app}/` }) },
      app,
    );
    expect(JSON.parse(String(init?.body))).toEqual({
      provider: "google",
      callbackURL: `${app}/`,
      errorCallbackURL: `${app}/?${SIGN_IN_FAILED_PARAM}`,
    });
  });

  it("leaves every other request alone", () => {
    const init = { method: "POST", body: "{}" };
    expect(withErrorCallback(`${app}/auth/sign-in/email`, init, app)).toBe(init);
    expect(withErrorCallback(start, { method: "GET" }, app)).toEqual({ method: "GET" });
    expect(withErrorCallback(start, undefined, app)).toBeUndefined();
  });
});
