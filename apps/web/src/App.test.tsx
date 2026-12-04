import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { currentUser } from "./lib/auth";
import { checkBackend } from "./lib/reachability";
import { messages } from "./messages/en";

vi.mock("./lib/auth", () => ({
  currentUser: vi.fn(),
  finishPendingSignOut: vi.fn().mockResolvedValue(undefined),
  signInWithGoogle: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("./lib/reachability", () => ({ checkBackend: vi.fn() }));

beforeEach(() => {
  vi.mocked(checkBackend).mockResolvedValue(null);
});

describe("App", () => {
  it("offers only Google sign-in when nobody is signed in (ACC-1)", async () => {
    vi.mocked(currentUser).mockResolvedValue(null);
    render(<App />);
    expect(
      await screen.findByRole("button", { name: messages.signIn.continueWithGoogle }),
    ).toBeDefined();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("notes a cancelled sign-in (ACC-4)", async () => {
    vi.mocked(currentUser).mockResolvedValue(null);
    render(<App initialFailure="cancelled" />);
    expect((await screen.findByRole("status")).textContent).toBe(messages.signIn.cancelled);
  });

  it("shows the signed-in account's email address (ACC-6)", async () => {
    vi.mocked(currentUser).mockResolvedValue({ id: "u1", name: "You", email: "you@gmail.com" });
    render(<App />);
    expect(await screen.findByText("you@gmail.com")).toBeDefined();
    expect(screen.getByRole("button", { name: messages.signedIn.signOut })).toBeDefined();
  });

  it("shows the offline page without a connection, and Try again checks again (APP-5)", async () => {
    vi.mocked(checkBackend).mockResolvedValueOnce("offline");
    vi.mocked(currentUser).mockResolvedValue(null);
    render(<App />);
    expect(await screen.findByText(messages.offline.offline)).toBeDefined();
    expect(currentUser).not.toHaveBeenCalled();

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
    vi.mocked(currentUser).mockResolvedValue({ id: "u1", name: "You", email: "you@gmail.com" });
    render(<App />);
    await screen.findByText(messages.offline.offline);

    await act(async () => window.dispatchEvent(new Event("online")));
    expect(await screen.findByText("you@gmail.com")).toBeDefined();
  });
});
