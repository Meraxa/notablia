import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { messages } from "@/messages/en";
import { FirstLoad } from "./first-load";

describe("FirstLoad", () => {
  it("keeps one status region, so a failure is announced where loading was (SYNC-9, SYNC-10)", () => {
    const { rerender } = render(<FirstLoad failed={false} onTryAgain={() => {}} />);
    const status = screen.getByRole("status");
    expect(status.textContent).toContain(messages.firstLoad.loading);
    rerender(<FirstLoad failed onTryAgain={() => {}} />);
    expect(screen.getByRole("status")).toBe(status);
    expect(status.textContent).toContain(messages.firstLoad.failed);
    expect(screen.getByRole("button", { name: messages.firstLoad.tryAgain })).toBeDefined();
  });
});
