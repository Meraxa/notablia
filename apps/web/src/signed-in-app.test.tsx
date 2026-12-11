import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deviceDb } from "./lib/db";
import { clearAccountData } from "./lib/device-data";
import { syncSources } from "./lib/downloads";
import { previewSource, type SourcePreview, subscribe } from "./lib/sources";
import { messages } from "./messages/en";
import { SignedInApp } from "./signed-in-app";

vi.mock("./lib/sources", async (original) => ({
  ...(await original<typeof import("./lib/sources")>()),
  previewSource: vi.fn(),
  subscribe: vi.fn(),
}));
vi.mock("./lib/downloads", () => ({ syncSources: vi.fn() }));

const sample: SourcePreview = {
  feedId: "f1",
  versionId: "v1",
  url: "https://docs.notablia.dev/sample/learn.json",
  title: "How notablia works",
  author: "notablia",
  homepage: "https://docs.notablia.dev/",
  itemCount: 12,
  policyCounts: { memorize: 12 },
  skippedCount: 0,
  alreadySubscribed: false,
};

const button = (name: string) => screen.getByRole("button", { name });
const field = () => screen.getByLabelText(messages.addSource.feedAddress) as HTMLInputElement;

function renderApp() {
  render(
    <SignedInApp
      user={{ id: "u1", name: "You", email: "you@gmail.com" }}
      onSignOut={() => {}}
      onInstall={null}
    />,
  );
}

/** The download puts the subscribed source on the device, as the real one would. */
function downloadsOnSubscribe() {
  vi.mocked(subscribe).mockImplementation(async (preview) => {
    vi.mocked(syncSources).mockImplementationOnce(async () => {
      await deviceDb().sources.put({
        feedId: preview.feedId,
        url: preview.url,
        versionId: preview.versionId,
        title: preview.title,
        author: preview.author,
        homepage: preview.homepage,
        itemCount: preview.itemCount,
        addedAt: new Date(),
      });
      return 1;
    });
  });
}

let online: ReturnType<typeof vi.spyOn>;

/** Focus moves in an effect just after the new screen appears. */
async function focused(element: Element) {
  await waitFor(() => expect(document.activeElement).toBe(element));
}

beforeEach(async () => {
  await clearAccountData();
  vi.mocked(previewSource).mockReset();
  vi.mocked(subscribe).mockReset();
  vi.mocked(syncSources).mockReset().mockResolvedValue(0);
  online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
  history.replaceState(null, "");
});

afterEach(() => online.mockRestore());

describe("adding the sample feed", () => {
  it("opens its preview at once, and Add lists it on the start screen (SRC-6, SRC-9, SRC-10)", async () => {
    vi.mocked(previewSource).mockResolvedValue({ ok: true, preview: sample });
    downloadsOnSubscribe();
    renderApp();

    fireEvent.click(await screen.findByRole("button", { name: messages.today.addSample }));
    expect(previewSource).toHaveBeenCalledWith("https://docs.notablia.dev/sample/learn.json");
    expect(screen.queryByLabelText(messages.addSource.feedAddress)).toBeNull();
    expect(await screen.findByText(sample.title)).toBeDefined();
    expect(screen.getByText(messages.preview.by("notablia"))).toBeDefined();
    expect(screen.getByText(messages.preview.items(12, { memorize: 12 }))).toBeDefined();
    expect(screen.getByRole("link", { name: /docs\.notablia\.dev/ }).getAttribute("href")).toBe(
      "https://docs.notablia.dev/",
    );

    fireEvent.click(button(messages.preview.add));
    // Back on Today, where Add the sample feed was opened (SRC-9).
    expect(await screen.findByText(messages.today.nothingNow)).toBeDefined();
    expect(subscribe).toHaveBeenCalledWith(sample);
    fireEvent.click(button(messages.nav.sources));
    expect(await screen.findByText(sample.title)).toBeDefined();
    expect(screen.getByText(messages.sources.items(12))).toBeDefined();
  });

  it("says so on the preview when it can't be loaded", async () => {
    vi.mocked(previewSource).mockResolvedValue({ ok: false, error: "failed" });
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.today.addSample }));
    expect(await screen.findByText(messages.addSource.errors.failed)).toBeDefined();
    expect(screen.queryByRole("button", { name: messages.preview.add })).toBeNull();
  });
});

describe("adding a source by URL", () => {
  async function openAddSource() {
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.today.addByUrl }));
  }

  it("shows an error below the field with its reason and keeps the address (SRC-13)", async () => {
    vi.mocked(previewSource).mockResolvedValue({
      ok: false,
      error: "not-reachable",
      detail: "The server answered 404 Not Found.",
    });
    await openAddSource();
    fireEvent.change(field(), { target: { value: "https://example.com/notes" } });
    fireEvent.click(button(messages.addSource.check));
    expect((await screen.findByRole("alert")).textContent).toBe(
      `${messages.addSource.errors["not-reachable"]} The server answered 404 Not Found.`,
    );
    expect(field().value).toBe("https://example.com/notes");
    expect(field().getAttribute("aria-invalid")).toBe("true");
  });

  it.each([
    ["invalid-url", messages.addSource.errors["invalid-url"]],
    ["not-a-feed", messages.addSource.errors["not-a-feed"]],
    ["newer-format", messages.addSource.errors["newer-format"]],
    ["too-big", messages.addSource.errors["too-big"]],
    ["rate-limited", messages.addSource.errors["rate-limited"]],
    ["failed", messages.addSource.errors.failed],
  ] as const)(
    "shows the message for %s (SRC-12, SRC-14, SRC-16 to SRC-19)",
    async (error, text) => {
      vi.mocked(previewSource).mockResolvedValue({ ok: false, error });
      await openAddSource();
      fireEvent.change(field(), { target: { value: "https://example.com/learn.json" } });
      fireEvent.click(button(messages.addSource.check));
      expect((await screen.findByRole("alert")).textContent).toBe(text);
    },
  );

  it("asks for an address without calling the source function", async () => {
    await openAddSource();
    fireEvent.click(button(messages.addSource.check));
    expect((await screen.findByRole("alert")).textContent).toBe(
      messages.addSource.errors["invalid-url"],
    );
    expect(previewSource).not.toHaveBeenCalled();
  });

  it("counts items that can't be learned yet (SRC-6)", async () => {
    vi.mocked(previewSource).mockResolvedValue({
      ok: true,
      preview: {
        ...sample,
        itemCount: 12,
        policyCounts: { memorize: 9, reference: 3 },
        skippedCount: 2,
      },
    });
    await openAddSource();
    fireEvent.change(field(), { target: { value: sample.url } });
    fireEvent.click(button(messages.addSource.check));
    expect(
      await screen.findByText(messages.preview.items(14, { memorize: 9, reference: 3 })),
    ).toBeDefined();
    expect(screen.getByText(messages.preview.skipped(2))).toBeDefined();
  });

  it("offers only Back for a source the user already has, which returns to the address (SRC-8)", async () => {
    vi.mocked(previewSource).mockResolvedValue({
      ok: true,
      preview: { ...sample, alreadySubscribed: true },
    });
    await openAddSource();
    fireEvent.change(field(), { target: { value: sample.url } });
    fireEvent.click(button(messages.addSource.check));
    expect(await screen.findByText(messages.preview.alreadyHave)).toBeDefined();
    expect(screen.queryByRole("button", { name: messages.preview.add })).toBeNull();

    await act(async () => {
      // The card's Back, next to where Add would be; the header has one too.
      fireEvent.click(
        screen.getAllByRole("button", { name: messages.preview.back }).at(-1) as HTMLElement,
      );
      await new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
    });
    expect(field().value).toBe(sample.url);
  });

  it("says that adding a source needs a connection, and disables Check (SRC-11)", async () => {
    online.mockReturnValue(false);
    await openAddSource();
    expect(screen.getByText(messages.addSource.offline)).toBeDefined();
    expect((button(messages.addSource.check) as HTMLButtonElement).disabled).toBe(true);

    online.mockReturnValue(true);
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.queryByText(messages.addSource.offline)).toBeNull();
    expect((button(messages.addSource.check) as HTMLButtonElement).disabled).toBe(false);
  });

  it("keeps the preview when the subscription can't be added", async () => {
    vi.mocked(previewSource).mockResolvedValue({ ok: true, preview: sample });
    vi.mocked(subscribe).mockRejectedValue(new Error("WRITE_CONFLICT"));
    await openAddSource();
    fireEvent.change(field(), { target: { value: sample.url } });
    fireEvent.click(button(messages.addSource.check));
    fireEvent.click(await screen.findByRole("button", { name: messages.preview.add }));
    expect(await screen.findByText(messages.addSource.errors.failed)).toBeDefined();
    expect(screen.getByText(sample.title)).toBeDefined();
  });
});

describe("the destinations", () => {
  it("opens Sources and Account from the tab bar, and marks the current one (ACC-6)", async () => {
    renderApp();
    await screen.findByText(messages.today.empty);
    expect(button(messages.nav.today).getAttribute("aria-current")).toBe("page");
    fireEvent.click(button(messages.nav.sources));
    expect(screen.getByText(messages.sources.empty)).toBeDefined();
    expect(button(messages.nav.sources).getAttribute("aria-current")).toBe("page");
    expect(button(messages.nav.today).getAttribute("aria-current")).toBeNull();
    fireEvent.click(button(messages.nav.account));
    expect(screen.getByText("you@gmail.com")).toBeDefined();
    fireEvent.click(button(messages.nav.today));
    expect(screen.getByText(messages.today.empty)).toBeDefined();
  });

  it("moves focus to the heading of each screen it opens, but not on the first one", async () => {
    renderApp();
    const account = await screen.findByRole("button", { name: messages.nav.account });
    expect(document.activeElement).toBe(document.body);
    fireEvent.click(account);
    await focused(screen.getByRole("heading", { level: 1, name: messages.nav.account }));
    fireEvent.click(button(messages.nav.today));
    await focused(await screen.findByRole("heading", { level: 1, name: messages.app.name }));
  });

  it("returns from Add a source to Sources, where it was opened (SRC-9)", async () => {
    vi.mocked(previewSource).mockResolvedValue({ ok: true, preview: sample });
    downloadsOnSubscribe();
    renderApp();
    await screen.findByText(messages.today.empty);
    fireEvent.click(button(messages.nav.sources));
    fireEvent.click(button(messages.sources.addSample));
    fireEvent.click(await screen.findByRole("button", { name: messages.preview.add }));
    expect(await screen.findByText(messages.sources.items(12))).toBeDefined();
    expect(button(messages.nav.sources).getAttribute("aria-current")).toBe("page");
  });

  it("leaves Add a source when another destination is selected", async () => {
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.today.addByUrl }));
    expect(screen.getByLabelText(messages.addSource.feedAddress)).toBeDefined();
    await act(async () => {
      fireEvent.click(button(messages.nav.account));
      await new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
    });
    expect(screen.queryByLabelText(messages.addSource.feedAddress)).toBeNull();
    expect(screen.getByText("you@gmail.com")).toBeDefined();
  });
});

describe("the Account screen", () => {
  it("shows the settings with their defaults, and a change applies at once (SET-1, SET-3, SET-6)", async () => {
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.nav.account }));
    const size = await screen.findByRole("group", {
      name: messages.settings["session-size"].label,
    });
    expect(within(size).getByText("20")).toBeDefined();
    fireEvent.click(
      within(size).getByRole("button", { name: messages.settings["session-size"].more }),
    );
    expect(await within(size).findByText("21")).toBeDefined();
    expect((await deviceDb().settings.get("session-size"))?.value).toBe(21);
  });
});
