import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { ErrorBoundary } from "./error-boundary";
import { checkSession } from "./lib/auth";
import { deviceDb, SOURCE_DEFAULTS } from "./lib/db";
import { clearAccountData, SESSION_STORAGE_KEY } from "./lib/device-data";
import { syncSources } from "./lib/downloads";
import { checkBackend } from "./lib/reachability";
import { syncSettingsNow } from "./lib/settings";
import * as sync from "./lib/sync";
import { eventsApi, markLoaded } from "./lib/sync";
import { messages } from "./messages/en";

vi.mock("./lib/auth", () => ({
  checkSession: vi.fn(),
  finishPendingSignOut: vi.fn().mockResolvedValue(undefined),
  signInWithGoogle: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("./lib/reachability", () => ({ checkBackend: vi.fn() }));
vi.mock("./lib/downloads", () => ({ syncSources: vi.fn().mockResolvedValue(0) }));
vi.mock("./lib/settings", async (original) => ({
  ...(await original<typeof import("./lib/settings")>()),
  syncSettingsNow: vi.fn().mockResolvedValue(undefined),
}));

const you = { id: "u1", name: "You", email: "you@gmail.com" };
const accountButton = () => screen.getByRole("button", { name: messages.accountMenu.name });
const signedIn = { kind: "signedIn" as const, user: you };
const signedOut = { kind: "signedOut" as const };

beforeEach(async () => {
  await clearAccountData();
  localStorage.clear();
  vi.mocked(checkBackend).mockReset().mockResolvedValue(null);
  vi.mocked(checkSession).mockReset();
  vi.mocked(syncSources).mockClear();
  vi.mocked(syncSettingsNow).mockClear();
  // The account has no learning events (SYNC-5).
  vi.spyOn(eventsApi, "fetch").mockResolvedValue([]);
  vi.spyOn(eventsApi, "save").mockResolvedValue();
});

/** A device that was signed in and loaded the account's data: it can start without the backend (DEV-9). */
async function deviceWithData() {
  localStorage.setItem("notablia.account", JSON.stringify(you));
  localStorage.setItem(`${SESSION_STORAGE_KEY}:session`, "{}");
  await markLoaded();
  await deviceDb().sources.put({
    feedId: "f1",
    url: "https://example.com/learn.json",
    versionId: "v1",
    title: "Notes",
    author: null,
    homepage: null,
    description: null,
    license: null,
    credits: null,
    itemCount: 1,
    origin: null,
    addedAt: new Date(),
    ...SOURCE_DEFAULTS,
  });
}

describe("App", () => {
  it("offers only Google sign-in when nobody is signed in (ACC-1)", async () => {
    vi.mocked(checkSession).mockResolvedValue(signedOut);
    render(<App />);
    expect(
      await screen.findByRole("button", { name: messages.signIn.continueWithGoogle }),
    ).toBeDefined();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("notes a cancelled sign-in (ACC-4)", async () => {
    vi.mocked(checkSession).mockResolvedValue(signedOut);
    render(<App initialFailure="cancelled" />);
    expect((await screen.findByRole("status")).textContent).toBe(messages.signIn.cancelled);
  });

  it("shows the home page and the email in the account menu (ACC-6, HOME-3)", async () => {
    vi.mocked(checkSession).mockResolvedValue(signedIn);
    render(<App />);
    expect(await screen.findByText(messages.home.firstDay)).toBeDefined();
    fireEvent.click(accountButton());
    expect(await screen.findByText(you.email)).toBeDefined();
    expect(screen.getByRole("button", { name: messages.signedIn.signOut })).toBeDefined();
  });

  it("shows the offline page without a connection, and Try again checks again (APP-5)", async () => {
    vi.mocked(checkBackend).mockResolvedValueOnce("offline");
    vi.mocked(checkSession).mockResolvedValue(signedOut);
    render(<App />);
    expect(await screen.findByText(messages.offline.offline)).toBeDefined();
    expect(checkSession).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: messages.offline.tryAgain }));
    expect(
      await screen.findByRole("button", { name: messages.signIn.continueWithGoogle }),
    ).toBeDefined();
  });

  it("says when the backend can't be reached with a connection (APP-5)", async () => {
    vi.mocked(checkBackend).mockResolvedValue("unreachable");
    render(<App />);
    expect(await screen.findByText(messages.offline.unreachable)).toBeDefined();
  });

  it("leaves the offline page by itself once back online (APP-6)", async () => {
    vi.mocked(checkBackend).mockResolvedValueOnce("offline");
    vi.mocked(checkSession).mockResolvedValue(signedIn);
    render(<App />);
    await screen.findByText(messages.offline.offline);
    // Lets React run its effects, one of which starts listening for "online".
    await act(async () => {});

    await act(async () => window.dispatchEvent(new Event("online")));
    expect(await screen.findByRole("button", { name: messages.accountMenu.name })).toBeDefined();
  });

  it("claims the device, downloads and syncs settings once the session is confirmed (ACC-8, DEV-5, SET-4, SET-5)", async () => {
    vi.mocked(checkSession).mockResolvedValue(signedIn);
    render(<App />);
    await screen.findByRole("button", { name: messages.accountMenu.name });
    await vi.waitFor(() => expect(syncSources).toHaveBeenCalled());
    expect(syncSettingsNow).toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem("notablia.account") ?? "null")).toEqual(you);
  });
});

describe("starting from the device's data", () => {
  it("shows the account at once, without waiting for the backend (DEV-9)", async () => {
    await deviceWithData();
    vi.mocked(checkBackend).mockReturnValue(new Promise(() => {}));
    render(<App />);
    expect(await screen.findByRole("button", { name: messages.accountMenu.name })).toBeDefined();
  });

  it("stays when the check can't reach the backend (DEV-10)", async () => {
    await deviceWithData();
    vi.mocked(checkBackend).mockResolvedValue("offline");
    render(<App />);
    await screen.findByRole("button", { name: messages.accountMenu.name });
    await act(async () => {});
    expect(checkSession).not.toHaveBeenCalled();
    expect(accountButton()).toBeDefined();
  });

  it("stays when the backend can't say whether the session is valid (DEV-10)", async () => {
    await deviceWithData();
    vi.mocked(checkSession).mockResolvedValue({ kind: "unknown" });
    render(<App />);
    await screen.findByRole("button", { name: messages.accountMenu.name });
    await vi.waitFor(() => expect(checkSession).toHaveBeenCalled());
    expect(accountButton()).toBeDefined();
  });

  it("shows the sign-in screen when the backend no longer accepts the session (DEV-10)", async () => {
    await deviceWithData();
    vi.mocked(checkSession).mockResolvedValue(signedOut);
    render(<App />);
    expect(
      await screen.findByRole("button", { name: messages.signIn.continueWithGoogle }),
    ).toBeDefined();
  });

  it("checks again, downloads and syncs settings when the browser is back online (DEV-5, SET-4, SET-5)", async () => {
    await deviceWithData();
    vi.mocked(checkBackend).mockResolvedValueOnce("offline").mockResolvedValue(null);
    vi.mocked(checkSession).mockResolvedValue(signedIn);
    render(<App />);
    await screen.findByRole("button", { name: messages.accountMenu.name });
    // Lets React run its effects, one of which starts listening for "online".
    await act(async () => {});
    expect(syncSources).not.toHaveBeenCalled();
    expect(syncSettingsNow).not.toHaveBeenCalled();
    await act(async () => window.dispatchEvent(new Event("online")));
    await vi.waitFor(() => expect(syncSources).toHaveBeenCalled());
    expect(syncSettingsNow).toHaveBeenCalled();
  });

  it("checks the backend first without local data, and shows the offline page (DEV-11, APP-5)", async () => {
    localStorage.setItem("notablia.account", JSON.stringify(you));
    localStorage.setItem(`${SESSION_STORAGE_KEY}:session`, "{}");
    vi.mocked(checkBackend).mockResolvedValue("offline");
    render(<App />);
    expect(await screen.findByText(messages.offline.offline)).toBeDefined();
  });

  it("checks the backend first without a session (DEV-11)", async () => {
    await deviceWithData();
    localStorage.removeItem(`${SESSION_STORAGE_KEY}:session`);
    vi.mocked(checkBackend).mockResolvedValue("offline");
    render(<App />);
    expect(await screen.findByText(messages.offline.offline)).toBeDefined();
  });
});

function Breaks(): never {
  throw new Error("a bug");
}

describe("APP-10: when something breaks", () => {
  beforeEach(() => {
    // React reports what the boundary caught.
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.mocked(console.error).mockRestore());

  it("shows a page with Reload when the local database can't be opened", async () => {
    await deviceWithData();
    vi.spyOn(sync, "isLoaded").mockRejectedValueOnce(new DOMException("", "UnknownError"));
    render(
      <ErrorBoundary>
        <App />
      </ErrorBoundary>,
    );
    expect((await screen.findByRole("alert")).textContent).toBe(
      `${messages.broken.title}${messages.broken.body}`,
    );
    expect(screen.getByRole("button", { name: messages.broken.reload })).toBeDefined();
  });

  it.each([
    ["on a device without an account's data", null],
    ["after Try again", "unreachable" as const],
  ])("shows it %s too", async (_, reason) => {
    vi.mocked(checkBackend).mockResolvedValueOnce(reason);
    vi.mocked(checkSession).mockResolvedValue(signedIn);
    const open = vi.spyOn(indexedDB, "open").mockImplementation(() => {
      throw new DOMException("Internal error opening backing store", "UnknownError");
    });
    render(
      <ErrorBoundary>
        <App />
      </ErrorBoundary>,
    );
    if (reason) {
      fireEvent.click(await screen.findByRole("button", { name: messages.offline.tryAgain }));
    }
    expect(await screen.findByRole("button", { name: messages.broken.reload })).toBeDefined();
    open.mockRestore();
  });

  it("shows it when an error breaks a screen", () => {
    render(
      <ErrorBoundary>
        <Breaks />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("heading", { name: messages.broken.title })).toBeDefined();
  });
});

describe("SYNC-14: starting while the backend can't be reached", () => {
  it("tries to save and to read the sources all the same, so Today can say since when it fails", async () => {
    await deviceWithData();
    vi.mocked(checkBackend).mockResolvedValue("unreachable");
    const save = vi.spyOn(sync, "syncEventsNow");
    render(<App />);
    await screen.findByRole("button", { name: messages.accountMenu.name });
    await vi.waitFor(() => expect(syncSources).toHaveBeenCalled());
    expect(save).toHaveBeenCalled();
    expect(accountButton()).toBeDefined();
  });
});
