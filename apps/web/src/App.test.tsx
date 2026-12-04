import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "./App";
import { messages } from "./messages/en";

vi.mock("./lib/auth", () => ({
  currentUser: vi.fn().mockResolvedValue(null),
  signIn: vi.fn(),
  signOut: vi.fn(),
}));

describe("App", () => {
  it("shows the sign-in form when nobody is signed in", async () => {
    render(<App />);
    expect(await screen.findByRole("button", { name: messages.signIn.submit })).toBeDefined();
  });
});
