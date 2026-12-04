import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "./App";
import { currentUser } from "./lib/auth";
import { messages } from "./messages/en";

vi.mock("./lib/auth", () => ({
  currentUser: vi.fn(),
  finishPendingSignOut: vi.fn().mockResolvedValue(undefined),
  signInWithGoogle: vi.fn(),
  signOut: vi.fn(),
}));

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
});
