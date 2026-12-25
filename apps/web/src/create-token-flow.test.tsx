import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAccessToken } from "@/lib/access-tokens";
import { messages } from "@/messages/en";
import { CreateTokenFlow } from "./create-token-flow";

vi.mock("./lib/access-tokens", async (original) => ({
  ...(await original<typeof import("./lib/access-tokens")>()),
  createAccessToken: vi.fn(),
}));

const TOKEN = "notablia_77d3427b1b7b33fa2fdf6b7b5425f8caad75f350e8fb3421d9bebc65d40a59d1";
const create = vi.mocked(createAccessToken);
const m = messages.createToken;

function renderFlow(online = true) {
  const onLeave = vi.fn();
  render(<CreateTokenFlow online={online} onLeave={onLeave} />);
  return onLeave;
}

const nameField = () => screen.getByRole("textbox", { name: m.name });
const createButton = () => screen.getByRole("button", { name: m.create });

async function createToken(name: string) {
  fireEvent.change(nameField(), { target: { value: name } });
  await act(async () => fireEvent.click(createButton()));
}

beforeEach(() => {
  create.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("MCP-2: Create a token", () => {
  it("expires in 90 days unless the user chooses otherwise", () => {
    renderFlow();
    expect(screen.getByRole("radio", { name: m.days["90"] }).getAttribute("aria-checked")).toBe(
      "true",
    );
  });

  it("asks for a name, and doesn't create a token without one", async () => {
    renderFlow();
    await createToken("   ");
    expect(screen.getByRole("alert").textContent).toBe(m.nameMissing);
    expect(create).not.toHaveBeenCalled();
  });

  it("creates the token with the trimmed name and the chosen expiry", async () => {
    create.mockResolvedValue({ ok: true, token: TOKEN });
    renderFlow();
    fireEvent.click(screen.getByRole("radio", { name: m.days["365"] }));
    await createToken("  Claude Code on my laptop ");
    expect(create).toHaveBeenCalledWith("Claude Code on my laptop", "365");
  });

  it("says so at the limit of 10 (MCP-4)", async () => {
    create.mockResolvedValue({ ok: false, error: "limit" });
    renderFlow();
    await createToken("Codex");
    expect(screen.getByText(messages.accessTokens.limit)).toBeDefined();
    expect(screen.queryByText(TOKEN)).toBeNull();
  });

  it("can't create offline (MCP-8)", () => {
    renderFlow(false);
    expect(screen.getByText(messages.accessTokens.offline)).toBeDefined();
    expect((createButton() as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("MCP-3, MCP-6: Your new token", () => {
  const n = messages.newToken;

  async function showToken() {
    create.mockResolvedValue({ ok: true, token: TOKEN });
    const onLeave = renderFlow();
    await createToken("Claude Code on my laptop");
    return onLeave;
  }

  it("shows the token and Claude Code's setup with it filled in", async () => {
    await showToken();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(n.title);
    expect(screen.getByText(TOKEN)).toBeDefined();
    expect(screen.getByText(/^claude mcp add --transport http/).textContent).toContain(
      `Bearer ${TOKEN}`,
    );
  });

  it("shows the chosen agent's setup and what to do with it", async () => {
    await showToken();
    fireEvent.click(screen.getByRole("radio", { name: n.agents.codex }));
    expect(screen.getByText(n.hints.codex)).toBeDefined();
    expect(screen.getByText(/^\[mcp_servers\.notablia\]/).textContent).toContain(
      `"Bearer ${TOKEN}"`,
    );
  });

  it("shows a repository's secret, and how a repository uploads (UP-12)", async () => {
    await showToken();
    fireEvent.click(screen.getByRole("radio", { name: n.agents.github }));
    expect(screen.getByText(`gh secret set NOTABLIA_TOKEN --body "${TOKEN}"`)).toBeDefined();
    expect(screen.getByText(n.hints.github)).toBeDefined();
    expect(screen.getByRole("link", { name: new RegExp(n.uploadHelp) })).toBeDefined();
    expect(screen.queryByRole("link", { name: new RegExp(messages.accessTokens.help) })).toBeNull();
  });

  it("copies the token and says Copied for two seconds", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await showToken();
    vi.useFakeTimers();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: n.copyToken })));
    expect(writeText).toHaveBeenCalledWith(TOKEN);
    expect(screen.getByRole("button", { name: messages.copy.copied })).toBeDefined();
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.getByRole("button", { name: n.copyToken })).toBeDefined();
  });

  it("leaves with Done or Back", async () => {
    const onLeave = await showToken();
    fireEvent.click(screen.getByRole("button", { name: n.done }));
    fireEvent.click(screen.getByRole("button", { name: messages.nav.back }));
    expect(onLeave).toHaveBeenCalledTimes(2);
  });
});
