import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  finishSignOut,
  isSignOutRequest,
  PENDING_SIGN_OUT_KEY,
  rememberSignOut,
} from "./pending-sign-out";

const url = "https://backend.example/auth/sign-out";
const signOutInit = {
  method: "POST",
  headers: new Headers({ "X-AmplifyGen3-Session": "session-token" }),
};

beforeEach(() => localStorage.clear());

describe("isSignOutRequest", () => {
  it("matches only the POST that ends the session", () => {
    expect(isSignOutRequest(url, { method: "POST" })).toBe(true);
    expect(isSignOutRequest(url, { method: "GET" })).toBe(false);
    expect(isSignOutRequest("https://backend.example/auth/sign-in/email", { method: "POST" })).toBe(
      false,
    );
  });
});

describe("a sign-out that couldn't reach the backend (ACC-12)", () => {
  it("keeps the session token for later", () => {
    rememberSignOut(url, signOutInit);
    expect(JSON.parse(localStorage.getItem(PENDING_SIGN_OUT_KEY) ?? "")).toEqual({
      url,
      session: "session-token",
    });
  });

  it("is sent again with the token, and forgotten once the backend accepts it", async () => {
    rememberSignOut(url, signOutInit);
    const send = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    await finishSignOut("key", send);
    const [sentUrl, init] = send.mock.calls[0];
    expect(sentUrl).toBe(url);
    expect(init.headers).toMatchObject({ apikey: "key", "X-AmplifyGen3-Session": "session-token" });
    expect(localStorage.getItem(PENDING_SIGN_OUT_KEY)).toBeNull();
  });

  it("is kept while the backend can't be reached or refuses it", async () => {
    rememberSignOut(url, signOutInit);
    await finishSignOut("key", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await finishSignOut("key", vi.fn().mockResolvedValue(new Response("{}", { status: 503 })));
    expect(localStorage.getItem(PENDING_SIGN_OUT_KEY)).not.toBeNull();
  });

  it("sends nothing when no sign-out is waiting", async () => {
    const send = vi.fn();
    await finishSignOut("key", send);
    expect(send).not.toHaveBeenCalled();
  });
});
