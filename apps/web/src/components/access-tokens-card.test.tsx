import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { TokensState } from "@/lib/access-tokens";
import { messages } from "@/messages/en";
import { AccessTokensCard } from "./access-tokens-card";
import { SAMPLE_NOW, SAMPLE_TOKENS, TEN_TOKENS } from "./access-tokens-card.sample";

const m = messages.accessTokens;

function renderCard(state: TokensState) {
  const onCreate = vi.fn();
  const onRevoke = vi.fn();
  render(
    <AccessTokensCard
      state={state}
      now={SAMPLE_NOW}
      notice={null}
      onCreate={onCreate}
      onRevoke={onRevoke}
    />,
  );
  return { onCreate, onRevoke };
}

const createButton = () => screen.queryByRole("button", { name: m.create });

describe("AccessTokensCard", () => {
  it("lists the tokens in the order given, each with its line and Revoke (MCP-1)", () => {
    renderCard({ kind: "ready", tokens: SAMPLE_TOKENS });
    const rows = screen.getAllByRole("listitem");
    expect(rows.map((row) => within(row).getAllByRole("paragraph")[0]?.textContent)).toEqual(
      SAMPLE_TOKENS.map((token) => token.name),
    );
    expect(rows[2]?.textContent).toContain("Expired on 18 December");
    expect(screen.getByRole("button", { name: m.revokeLabel("Codex at work") })).toBeDefined();
  });

  it("says when there are no tokens, and offers to create one (MCP-1)", () => {
    const { onCreate } = renderCard({ kind: "ready", tokens: [] });
    expect(screen.getByText(m.empty)).toBeDefined();
    fireEvent.click(createButton() as HTMLElement);
    expect(onCreate).toHaveBeenCalledOnce();
  });

  it("turns Create a token off at 10 tokens that haven't expired (MCP-4)", () => {
    renderCard({ kind: "ready", tokens: TEN_TOKENS });
    expect((createButton() as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(m.limit)).toBeDefined();
  });

  it("doesn't count an expired token towards the limit (MCP-5)", () => {
    const expired = { ...TEN_TOKENS[0], id: "old", expiresAt: new Date(2026, 11, 1) } as const;
    renderCard({ kind: "ready", tokens: [...TEN_TOKENS.slice(1), expired] });
    expect((createButton() as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByText(m.limit)).toBeNull();
  });

  it("says so offline, without the list and the button (MCP-8)", () => {
    renderCard({ kind: "offline" });
    expect(screen.getByText(m.offline)).toBeDefined();
    expect(screen.queryByRole("list")).toBeNull();
    expect(createButton()).toBeNull();
  });

  it("asks before revoking, and revokes only on Revoke (MCP-7)", async () => {
    const { onRevoke } = renderCard({ kind: "ready", tokens: SAMPLE_TOKENS });
    const revoke = (name: string) =>
      fireEvent.click(screen.getByRole("button", { name: m.revokeLabel(name) }));

    revoke("Claude Code on my laptop");
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog.textContent).toContain(m.revokeDialog.title("Claude Code on my laptop"));
    expect(dialog.textContent).toContain(m.revokeDialog.body);
    fireEvent.click(within(dialog).getByRole("button", { name: messages.dialog.cancel }));
    expect(onRevoke).not.toHaveBeenCalled();

    revoke("Claude Code on my laptop");
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: m.revoke }),
    );
    expect(onRevoke).toHaveBeenCalledWith(SAMPLE_TOKENS[1]);
  });
});
