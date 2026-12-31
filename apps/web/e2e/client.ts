import type { Page } from "@playwright/test";

// Tests sign in through the app's own backend client, not through its screens
// (ACC-14). Each helper imports the client module from the dev server inside
// the page, so it is the same instance the app uses.

type BackendModule = typeof import("../src/lib/backend");

/** A test user of e2e/global-setup.ts; `E2E` is shared by the tests that look only at their own data. */
export type TestUser =
  | "E2E"
  | "E2E_OTHER"
  | "E2E_FIRST_RUN"
  | "E2E_OFFLINE"
  | "E2E_ONE_SOURCE"
  | "E2E_BROWSE"
  | "E2E_BROWSE_LIVE"
  | "E2E_DOWNLOAD"
  | "E2E_SETTINGS"
  | "E2E_SEARCH"
  | "E2E_SYNC"
  | "E2E_MARKS"
  | "E2E_MARK_WORDS"
  | "E2E_SELECT"
  | "E2E_SELECT_KEYS"
  | "E2E_UPDATES"
  | "E2E_CHECK"
  | "E2E_CONTENT"
  | "E2E_COURSE"
  | "E2E_HOSTED"
  | "E2E_FILE"
  | "E2E_FILE_COURSE"
  | "E2E_TOKENS"
  | "E2E_MCP"
  | "E2E_STATISTICS"
  | "E2E_WORDS"
  | "E2E_NOTES"
  | "E2E_UPLOADS"
  | "E2E_UPLOADS_OTHER"
  | "E2E_REPOSITORY"
  | "E2E_SOUNDS"
  | "E2E_QUOTES"
  | "E2E_UNREADABLE"
  | "E2E_PROGRESS"
  | "E2E_PROGRESS_OTHER";

export function testUser(user: TestUser = "E2E") {
  const email = process.env[`${user}_EMAIL`];
  const password = process.env[`${user}_PASSWORD`];
  if (!email || !password) throw new Error("e2e/global-setup.ts didn't run");
  return { email, password };
}

/** Signs the page in as a test user. Resolves to an error message, or null. */
export function signIn(page: Page, user: TestUser = "E2E") {
  return page.evaluate(async ({ email, password }) => {
    const url = "/src/lib/backend.ts"; // a URL on the dev server, loaded in the page
    const { backend } = (await import(url)) as BackendModule;
    const { error } = await backend().auth.signIn.email({ email, password });
    return error ? error.message : null;
  }, testUser(user));
}

export function signOut(page: Page) {
  return page.evaluate(async () => {
    const url = "/src/lib/backend.ts"; // a URL on the dev server, loaded in the page
    const { backend } = (await import(url)) as BackendModule;
    await backend().auth.signOut();
  });
}

/** The sessions of the signed-in account, as the backend reports them; null when signed out. */
export function listSessions(page: Page) {
  return page.evaluate(async () => {
    const url = "/src/lib/backend.ts"; // a URL on the dev server, loaded in the page
    const { backend } = (await import(url)) as BackendModule;
    const { data, error } = await backend().auth.listSessions();
    if (error || !data) return null;
    return data.sessions.map((s) => ({
      id: s.id,
      createdAt: String(s.createdAt),
      expiresAt: String(s.expiresAt),
    }));
  });
}

/** Tries to create an account with email and password. Resolves to the error code, or null. */
export function signUp(page: Page, email: string, password: string) {
  return page.evaluate(
    async ({ email, password }) => {
      const url = "/src/lib/backend.ts"; // a URL on the dev server, loaded in the page
      const { backend } = (await import(url)) as BackendModule;
      const { error } = await backend().auth.signUp.email({ email, password, name: email });
      return error ? (error.code ?? error.message) : null;
    },
    { email, password },
  );
}

/**
 * The ID of the page's own session, from the `sid` claim of its access token.
 * Tests share one test user, so they follow their own sessions by ID.
 */
export function sessionId(page: Page) {
  return page.evaluate(async () => {
    const url = "/src/lib/backend.ts"; // a URL on the dev server, loaded in the page
    const { backend } = (await import(url)) as BackendModule;
    const { data } = await backend().auth.getSession();
    const token = data.session?.access_token;
    if (!token) return null;
    const claims = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof claims.sid === "string" ? claims.sid : null;
  });
}

/** How many learning events the page's signed-in user has on the account (SYNC-1). */
export function accountEventCount(page: Page) {
  return page.evaluate(async () => {
    const url = "/src/lib/backend.ts"; // a URL on the dev server, loaded in the page
    const { backend } = (await import(url)) as BackendModule;
    const { data, error } = await backend().from("learning_events").select("number");
    if (error) throw new Error(error.message);
    return data.length;
  });
}

/** The learning events of the page's signed-in user on the account, in order (SYNC-1). */
export function accountEvents(page: Page) {
  return page.evaluate(async () => {
    const url = "/src/lib/backend.ts"; // a URL on the dev server, loaded in the page
    const { backend } = (await import(url)) as BackendModule;
    const { data, error } = await backend()
      .from("learning_events")
      .select("kind, skill_id, rating, feedback")
      .order("number");
    if (error) throw new Error(error.message);
    return data as Array<{
      kind: string;
      skill_id: string;
      rating: number | null;
      feedback: string | null;
    }>;
  });
}
