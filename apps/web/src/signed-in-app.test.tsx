import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type AccessToken,
  createAccessToken,
  loadAccessTokens,
  revokeAccessToken,
} from "./lib/access-tokens";
import { acceptUpdate, describeChanges, loadChanges } from "./lib/changes";
import { deviceDb, type ItemRow, SOURCE_DEFAULTS, type WaitingSourceRow } from "./lib/db";
import { clearAccountData } from "./lib/device-data";
import { syncSources } from "./lib/downloads";
import * as files from "./lib/export";
import * as media from "./lib/media";
import {
  addWaitingSource,
  previewSource,
  removeHostedSource,
  removeSubscription,
  type SourcePreview,
  setAutoUpdate,
  setPause,
  subscribe,
} from "./lib/sources";
import * as start from "./lib/start";
import { eventsApi, isLoaded, markLoaded } from "./lib/sync";
import { messages } from "./messages/en";
import { SignedInApp } from "./signed-in-app";

vi.mock("./lib/sources", async (original) => ({
  ...(await original<typeof import("./lib/sources")>()),
  previewSource: vi.fn(),
  subscribe: vi.fn(),
  addWaitingSource: vi.fn(),
  removeHostedSource: vi.fn(),
  setAutoUpdate: vi.fn(),
  setPause: vi.fn(),
  removeSubscription: vi.fn(),
}));
vi.mock("./lib/access-tokens", async (original) => ({
  ...(await original<typeof import("./lib/access-tokens")>()),
  loadAccessTokens: vi.fn(),
  createAccessToken: vi.fn(),
  revokeAccessToken: vi.fn(),
}));
vi.mock("./lib/downloads", () => ({ syncSources: vi.fn() }));
vi.mock("./lib/changes", async (original) => ({
  ...(await original<typeof import("./lib/changes")>()),
  loadChanges: vi.fn(),
  acceptUpdate: vi.fn(),
}));

const sample: SourcePreview = {
  feedId: "f1",
  versionId: "v1",
  url: "https://docs.notablia.dev/feeds/how-notablia-works/learn.json",
  title: "How notablia works",
  author: "notablia",
  homepage: "https://docs.notablia.dev/",
  description: null,
  license: null,
  credits: null,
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
        description: preview.description,
        license: preview.license,
        credits: preview.credits,
        itemCount: preview.itemCount,
        origin: preview.url === null ? "file" : null,
        addedAt: new Date(),
        ...SOURCE_DEFAULTS,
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
  await markLoaded();
  // The account has no learning events; nothing reaches the network (SYNC-5).
  vi.spyOn(eventsApi, "fetch").mockResolvedValue([]);
  vi.spyOn(eventsApi, "save").mockResolvedValue();
  vi.mocked(previewSource).mockReset();
  vi.mocked(subscribe).mockReset();
  vi.mocked(setAutoUpdate).mockReset().mockResolvedValue();
  vi.mocked(setPause).mockReset().mockResolvedValue();
  vi.mocked(removeSubscription).mockReset().mockResolvedValue();
  vi.mocked(addWaitingSource).mockReset();
  vi.mocked(removeHostedSource).mockReset();
  vi.mocked(loadChanges).mockReset();
  vi.mocked(acceptUpdate).mockReset();
  vi.mocked(syncSources).mockReset().mockResolvedValue(0);
  vi.mocked(loadAccessTokens).mockReset().mockResolvedValue([]);
  vi.mocked(createAccessToken).mockReset();
  vi.mocked(revokeAccessToken).mockReset().mockResolvedValue();
  online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
  history.replaceState(null, "");
});

afterEach(() => {
  online.mockRestore();
  vi.mocked(eventsApi.fetch).mockRestore();
  vi.mocked(eventsApi.save).mockRestore();
});

describe("adding a common feed", () => {
  /** The sample feed's row in the catalog on Add a source (CF-4). */
  const sampleRow = () => screen.getByRole("button", { name: new RegExp(`^${sample.title}`) });

  async function openCatalog() {
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.today.addSource }));
    expect(screen.getByRole("heading", { name: messages.addSource.catalog })).toBeDefined();
  }

  it("opens its preview at once, and Add lists it on the start screen (SRC-6, SRC-9, CF-5, CF-7)", async () => {
    vi.mocked(previewSource).mockResolvedValue({ ok: true, preview: sample });
    downloadsOnSubscribe();
    await openCatalog();

    fireEvent.click(sampleRow());
    expect(previewSource).toHaveBeenCalledWith(sample.url);
    expect(await screen.findByRole("heading", { name: sample.title })).toBeDefined();
    expect(screen.getByText(messages.preview.by("notablia"))).toBeDefined();
    expect(screen.getByText(messages.preview.items(12, { memorize: 12 }))).toBeDefined();
    expect(screen.getByRole("link", { name: /docs\.notablia\.dev/ }).getAttribute("href")).toBe(
      "https://docs.notablia.dev/",
    );

    fireEvent.click(button(messages.preview.add));
    // Back on Today, where Add a source was opened (SRC-9).
    expect(await screen.findByText(messages.today.nothingNow)).toBeDefined();
    expect(subscribe).toHaveBeenCalledWith(sample);
    fireEvent.click(button(messages.nav.sources));
    expect(await screen.findByText(sample.title)).toBeDefined();
    expect(screen.getByText(messages.sources.items(12))).toBeDefined();

    // CF-4: the catalog marks it "Added".
    fireEvent.click(button(messages.sources.addSource));
    expect(sampleRow().textContent).toContain(messages.addSource.added);
  });

  it("returns from the preview to Add a source with Back (CF-5)", async () => {
    vi.mocked(previewSource).mockResolvedValue({ ok: true, preview: sample });
    await openCatalog();
    fireEvent.click(sampleRow());
    await screen.findByRole("heading", { name: sample.title });
    // The header's Back; the preview has a Back button of its own too.
    const [back] = screen.getAllByRole("button", { name: messages.nav.back });
    await act(async () => {
      fireEvent.click(back);
      await new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
    });
    expect(screen.getByRole("heading", { name: messages.addSource.catalog })).toBeDefined();
  });

  it("shows the description, license and credits on the preview (SRC-6)", async () => {
    vi.mocked(previewSource).mockResolvedValue({
      ok: true,
      preview: {
        ...sample,
        description: "The ten most critical risks to web applications.",
        license: "CC-BY-SA-4.0",
        credits: [
          {
            title: "OWASP Top 10:2021",
            author: "OWASP Foundation",
            url: "https://owasp.org/Top10/",
            license: "CC-BY-SA-4.0",
          },
        ],
      },
    });
    await openCatalog();
    fireEvent.click(sampleRow());
    expect(
      await screen.findByText("The ten most critical risks to web applications."),
    ).toBeDefined();
    expect(screen.getByRole("link", { name: /^CC-BY-SA-4\.0/ }).getAttribute("href")).toBe(
      "https://spdx.org/licenses/CC-BY-SA-4.0.html",
    );
    expect(screen.getByRole("link", { name: /^OWASP Top 10:2021/ }).getAttribute("href")).toBe(
      "https://owasp.org/Top10/",
    );
    expect(
      screen.getByText(messages.preview.credit("OWASP Foundation", "CC-BY-SA-4.0")),
    ).toBeDefined();
  });

  it("says so on the preview when it can't be loaded", async () => {
    vi.mocked(previewSource).mockResolvedValue({ ok: false, error: "failed" });
    await openCatalog();
    fireEvent.click(sampleRow());
    expect(await screen.findByText(messages.addSource.errors.failed)).toBeDefined();
    expect(screen.queryByRole("button", { name: messages.preview.add })).toBeNull();
  });

  it("shows the catalog offline, but its rows can't be selected (CF-6)", async () => {
    online.mockReturnValue(false);
    await openCatalog();
    expect((sampleRow() as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("adding a source by URL", () => {
  async function openAddSource() {
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.today.addSource }));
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
    fireEvent.click(button(messages.sources.addSource));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${sample.title}`) }));
    fireEvent.click(await screen.findByRole("button", { name: messages.preview.add }));
    expect(await screen.findByText(messages.sources.items(12))).toBeDefined();
    expect(button(messages.nav.sources).getAttribute("aria-current")).toBe("page");
  });

  it("leaves Add a source when another destination is selected", async () => {
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.today.addSource }));
    expect(screen.getByLabelText(messages.addSource.feedAddress)).toBeDefined();
    await act(async () => {
      fireEvent.click(button(messages.nav.account));
      await new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
    });
    expect(screen.queryByLabelText(messages.addSource.feedAddress)).toBeNull();
    expect(screen.getByText("you@gmail.com")).toBeDefined();
  });
});

describe("SYNC-14: Today, when the account couldn't be reached for more than a day", () => {
  const since = new Date(Date.now() - 25 * 60 * 60_000);
  const review = (id: string) => ({
    id,
    skillId: "f1/a/recall",
    revision: "sha256:a",
    rating: 3 as const,
    shownAt: since,
    ratedAt: since,
    utcOffset: 0,
    unsaved: 1 as const,
  });

  it("says since when progress isn't saved, until it is", async () => {
    await deviceDb().reviews.bulkAdd([review("r1"), review("r2")]);
    await deviceDb().failures.bulkPut([
      { what: "saving", since },
      { what: "sources", since },
    ]);
    renderApp();
    const note = await screen.findByText(messages.today.savingFails(since, 2));
    expect(note.getAttribute("role")).toBe("status");
    expect(screen.queryByText(messages.today.sourcesFail(since))).toBeNull();
    await deviceDb().failures.clear();
    await waitFor(() =>
      expect(screen.queryByText(messages.today.savingFails(since, 2))).toBeNull(),
    );
  });

  it("says since when the sources aren't updated, but nothing offline", async () => {
    await deviceDb().failures.put({ what: "sources", since });
    renderApp();
    await screen.findByText(messages.today.sourcesFail(since));
    online.mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event("offline")));
    expect(screen.queryByText(messages.today.sourcesFail(since))).toBeNull();
  });

  it("counts a review in words", () => {
    const day = new Date("2026-12-24T12:00:00Z");
    expect(messages.today.savingFails(day, 1)).toBe(
      "Your progress hasn't been saved to your account since 24 December. 1 review is only on this device. notablia keeps trying while it's open.",
    );
    expect(messages.today.savingFails(day, 42)).toContain("42 reviews are only on this device.");
  });
});

describe("the Search tab", () => {
  async function withNotes() {
    await deviceDb().sources.put({
      feedId: "a",
      url: "https://example.com/a.json",
      versionId: "v1",
      title: "Security notes",
      author: null,
      homepage: null,
      description: null,
      license: null,
      credits: null,
      itemCount: 3,
      origin: null,
      addedAt: new Date(),
      ...SOURCE_DEFAULTS,
    });
    const concept = (
      itemId: string,
      term: string,
      body: string,
      policy: string,
      position: number,
    ) => ({
      feedId: "a",
      itemId,
      position,
      revision: `sha256:${itemId}`,
      kind: "concept",
      policy,
      content: { term, body },
      url: `https://example.com/${itemId}`,
    });
    await deviceDb().items.bulkPut([
      concept(
        "git",
        "git: undo things",
        "| Command | Does |\n| --- | --- |\n| `git restore` | Discard changes |",
        "reference",
        0,
      ),
      concept("http", "HTTP status codes", "403 means Forbidden.", "reference", 1),
      concept("access", "Broken access control", "Acting outside your permissions.", "memorize", 2),
    ]);
  }

  const result = (name: string) => screen.getByRole("button", { name: new RegExp(name) });

  it("offers Add a source without sources (SEARCH-10)", async () => {
    renderApp();
    await screen.findByText(messages.today.empty);
    fireEvent.click(button(messages.nav.search));
    expect(await screen.findByText(messages.search.noSources)).toBeDefined();
    fireEvent.click(button(messages.search.addSource));
    expect(screen.getByLabelText(messages.addSource.feedAddress)).toBeDefined();
  });

  it("shows the reference items on a first visit, then finds items as the user types (SEARCH-3, SEARCH-7, SEARCH-8)", async () => {
    await withNotes();
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.nav.search }));
    expect(await screen.findByText(messages.search.hint)).toBeDefined();
    expect(result("git: undo things")).toBeDefined();
    expect(result("HTTP status codes")).toBeDefined();
    expect(screen.queryByRole("button", { name: /Broken access control/ })).toBeNull();

    fireEvent.change(screen.getByLabelText(messages.search.field), { target: { value: "forbid" } });
    expect(await screen.findByText(messages.search.count(1))).toBeDefined();
    expect(result("HTTP status codes")).toBeDefined();
    fireEvent.change(screen.getByLabelText(messages.search.field), {
      target: { value: "kubernetes" },
    });
    expect(await screen.findByText(messages.search.nothing)).toBeDefined();
  });

  it("opens one result at a time, with its status, and records it as recently opened (SEARCH-11 to SEARCH-13)", async () => {
    await withNotes();
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.nav.search }));
    fireEvent.click(await screen.findByRole("button", { name: /git: undo things/ }));
    expect(result("git: undo things").getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(messages.search.status.reference)).toBeDefined();
    expect(screen.getByRole("cell", { name: "Discard changes" })).toBeDefined();

    fireEvent.click(result("HTTP status codes"));
    expect(result("git: undo things").getAttribute("aria-expanded")).toBe("false");
    expect(result("HTTP status codes").getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(result("HTTP status codes"));
    expect(result("HTTP status codes").getAttribute("aria-expanded")).toBe("false");
    await waitFor(async () =>
      expect((await deviceDb().searchHistory.toArray()).map((row) => row.itemId).sort()).toEqual([
        "git",
        "http",
      ]),
    );
    // Opening records nothing else (SEARCH-14).
    expect(await deviceDb().cards.count()).toBe(0);
    expect(await deviceDb().reviews.count()).toBe(0);
  });

  it("filters by policy, and lists a policy's items with nothing typed (SEARCH-4, SEARCH-9)", async () => {
    await withNotes();
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.nav.search }));
    fireEvent.click(await screen.findByRole("radio", { name: messages.search.filters.memorize }));
    expect(await screen.findByText(messages.search.count(1))).toBeDefined();
    expect(result("Broken access control")).toBeDefined();
    expect(screen.queryByRole("button", { name: /git: undo things/ })).toBeNull();
  });

  it("keeps the query, the filter and the open result while the user is on another destination (SEARCH-15)", async () => {
    await withNotes();
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.nav.search }));
    fireEvent.change(await screen.findByLabelText(messages.search.field), {
      target: { value: "http" },
    });
    fireEvent.click(await screen.findByRole("button", { name: /HTTP status codes/ }));
    fireEvent.click(button(messages.nav.today));
    fireEvent.click(button(messages.nav.search));
    expect(((await screen.findByLabelText(messages.search.field)) as HTMLInputElement).value).toBe(
      "http",
    );
    expect(
      (await screen.findByRole("button", { name: /HTTP status codes/ })).getAttribute(
        "aria-expanded",
      ),
    ).toBe("true");
  });
});

describe("the Statistics tab", () => {
  it("opens from the tab bar, offline too, and follows events that arrive while it is open (STAT-1, STAT-2)", async () => {
    online.mockReturnValue(false);
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.nav.statistics }));
    expect(await screen.findByText(messages.statistics.empty)).toBeDefined();
    await focused(screen.getByRole("heading", { level: 1, name: messages.nav.statistics }));
    expect(button(messages.nav.statistics).getAttribute("aria-current")).toBe("page");

    const at = new Date();
    await deviceDb().reviews.add({
      id: "r1",
      skillId: "f1/a/recall",
      revision: "sha256:r",
      rating: 3,
      shownAt: at,
      ratedAt: at,
      utcOffset: 0 - at.getTimezoneOffset(),
    });
    expect(await screen.findByText(messages.statistics.historyTotal(1, 1))).toBeDefined();
    expect(screen.queryByText(messages.statistics.empty)).toBeNull();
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

  it("saves the progress as a file, and says so when it can't be made (PROG-1)", async () => {
    const p = messages.progress;
    const save = vi.spyOn(files, "saveFile").mockImplementation(() => {});
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.nav.account }));
    vi.spyOn(deviceDb().reviews, "toArray").mockRejectedValueOnce(new Error("unreadable"));
    fireEvent.click(await screen.findByRole("button", { name: p.download }));
    expect(await screen.findByText(p.failed)).toBeDefined();
    expect(save).not.toHaveBeenCalled();

    // Selected twice while the file is made, it's saved once.
    fireEvent.click(await screen.findByRole("button", { name: p.download }));
    fireEvent.click(screen.getByRole("button", { name: p.preparing }));
    expect(screen.queryByText(p.failed)).toBeNull();
    await screen.findByRole("button", { name: p.download });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]?.[0].name).toMatch(/^notablia-progress-\d{4}-\d\d-\d\d\.json$/);
    save.mockRestore();
  });

  const token: AccessToken = {
    id: "t1",
    name: "Claude Code on my laptop",
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60_000),
    lastUsedAt: null,
  };
  const t = messages.accessTokens;

  it("reads the tokens when it opens, and Revoke says so and reads them again (MCP-7, MCP-8)", async () => {
    vi.mocked(loadAccessTokens).mockResolvedValueOnce([token]).mockResolvedValue([]);
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.nav.account }));
    fireEvent.click(await screen.findByRole("button", { name: t.revokeLabel(token.name) }));
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: t.revoke }),
    );
    expect(await screen.findByText(t.revoked(token.name))).toBeDefined();
    expect(revokeAccessToken).toHaveBeenCalledWith("t1");
    expect(await screen.findByText(t.empty)).toBeDefined();
    expect(loadAccessTokens).toHaveBeenCalledTimes(2);
  });

  it("says once that notablia can't be reached when neither Revoke nor reading the tokens works (MCP-7)", async () => {
    vi.mocked(loadAccessTokens)
      .mockResolvedValueOnce([token])
      .mockRejectedValue(new Error("unreachable"));
    vi.mocked(revokeAccessToken).mockRejectedValue(new Error("unreachable"));
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.nav.account }));
    fireEvent.click(await screen.findByRole("button", { name: t.revokeLabel(token.name) }));
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: t.revoke }),
    );
    expect(await screen.findByText(t.failed)).toBeDefined();
    await waitFor(() => expect(loadAccessTokens).toHaveBeenCalledTimes(2));
    expect(screen.getAllByText(t.failed)).toHaveLength(1);
  });

  it("says that notablia can't be reached when Revoke fails but the tokens can be read (MCP-7)", async () => {
    vi.mocked(loadAccessTokens).mockResolvedValue([token]);
    vi.mocked(revokeAccessToken).mockRejectedValue(new Error("unreachable"));
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.nav.account }));
    fireEvent.click(await screen.findByRole("button", { name: t.revokeLabel(token.name) }));
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: t.revoke }),
    );
    expect(await screen.findByText(t.failed)).toBeDefined();
    expect(screen.getByRole("button", { name: t.revokeLabel(token.name) })).toBeDefined();
  });

  it("creates a token, and Done returns to Account, which reads the tokens again (MCP-3, MCP-8)", async () => {
    vi.mocked(createAccessToken).mockResolvedValue({ ok: true, token: "notablia_0123" });
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.nav.account }));
    fireEvent.click(await screen.findByRole("button", { name: t.create }));
    await focused(screen.getByRole("heading", { level: 1, name: messages.createToken.title }));
    fireEvent.change(screen.getByRole("textbox", { name: messages.createToken.name }), {
      target: { value: "Claude Code on my laptop" },
    });
    fireEvent.click(screen.getByRole("button", { name: messages.createToken.create }));
    await focused(await screen.findByRole("heading", { level: 1, name: messages.newToken.title }));
    expect(screen.getByText("notablia_0123")).toBeDefined();

    vi.mocked(loadAccessTokens).mockResolvedValue([token]);
    fireEvent.click(screen.getByRole("button", { name: messages.newToken.done }));
    expect(await screen.findByRole("button", { name: t.revokeLabel(token.name) })).toBeDefined();
    expect(screen.queryByText("notablia_0123")).toBeNull();
    expect(loadAccessTokens).toHaveBeenCalledTimes(2);
  });
});

describe("SYNC-9, SYNC-10: the first load on a device", () => {
  beforeEach(async () => {
    await clearAccountData();
  });

  it("says it is loading, without the tab bar, and shows Today once the account's data is on the device", async () => {
    let fetched: () => void = () => {};
    vi.mocked(eventsApi.fetch).mockImplementation(
      () =>
        new Promise((resolve) => {
          fetched = () => resolve([]);
        }),
    );
    renderApp();
    expect(await screen.findByText(messages.firstLoad.loading)).toBeDefined();
    expect(screen.queryByRole("navigation")).toBeNull();
    // The events are fetched after the sources and the upload; resolve the fetch once it runs.
    await waitFor(() => expect(syncSources).toHaveBeenCalled());
    await waitFor(() => expect(eventsApi.fetch).toHaveBeenCalled());
    await act(async () => fetched());
    expect(await screen.findByText(messages.today.empty)).toBeDefined();
    expect(screen.getByRole("navigation")).toBeDefined();
    expect(await isLoaded()).toBe(true);
  });

  it("reads Today only once the data is there, and the sounds after it (DEV-19, MEDIA-10)", async () => {
    const order: string[] = [];
    const { readStart } = start;
    vi.spyOn(start, "readStart").mockImplementation(async (...input) => {
      const data = await readStart(...input);
      order.push((await isLoaded()) ? "Today" : "Today, too early");
      return data;
    });
    vi.spyOn(media, "syncMedia").mockImplementation(async () => {
      order.push("sounds");
    });
    let fetched: () => void = () => {};
    vi.mocked(eventsApi.fetch).mockImplementation(
      () =>
        new Promise((resolve) => {
          fetched = () => resolve([]);
        }),
    );
    renderApp();
    await waitFor(() => expect(eventsApi.fetch).toHaveBeenCalled());
    expect(order).toEqual([]);
    await act(async () => fetched());
    expect(await screen.findByText(messages.today.empty)).toBeDefined();
    await waitFor(() => expect(order).toContain("sounds"));
    expect(order[0]).toBe("Today");
    expect(order).not.toContain("Today, too early");
  });

  it("says so when loading fails, and Try again loads again", async () => {
    const fetch = vi.mocked(eventsApi.fetch).mockRejectedValueOnce(new Error("offline"));
    renderApp();
    expect(await screen.findByText(messages.firstLoad.failed)).toBeDefined();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(await isLoaded()).toBe(false);

    fetch.mockResolvedValue([]);
    fireEvent.click(screen.getByRole("button", { name: messages.firstLoad.tryAgain }));
    expect(await screen.findByText(messages.today.empty)).toBeDefined();
  });

  it("fails when the sources can't be downloaded either", async () => {
    vi.mocked(syncSources).mockRejectedValueOnce(new Error("offline"));
    renderApp();
    expect(await screen.findByText(messages.firstLoad.failed)).toBeDefined();
  });
});

describe("the source screen (SRC-20 to SRC-25)", () => {
  async function withSource() {
    await deviceDb().sources.put({
      feedId: "f1",
      url: "https://example.com/learn.json",
      versionId: "v1",
      title: "Notes",
      author: "notablia",
      homepage: null,
      description: null,
      license: null,
      credits: null,
      itemCount: 2,
      origin: null,
      addedAt: new Date(),
      ...SOURCE_DEFAULTS,
    });
  }

  async function openSource() {
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.nav.sources }));
    fireEvent.click(await screen.findByRole("button", { name: /Notes/ }));
    await screen.findByRole("heading", { level: 1, name: "Notes" });
  }

  it("opens from its row on Sources, and Back returns there", async () => {
    await withSource();
    await openSource();
    expect(screen.getByText(messages.source.by("notablia"))).toBeDefined();
    expect(screen.getByText("https://example.com/learn.json")).toBeDefined();
    fireEvent.click(button(messages.nav.back));
    expect(
      await screen.findByRole("heading", { level: 1, name: messages.nav.sources }),
    ).toBeDefined();
  });

  it("asks how long to pause, pauses, and reads the subscriptions again (SRC-20, DEV-5)", async () => {
    await withSource();
    await openSource();
    fireEvent.click(button(messages.source.pause));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: messages.source.pauseDialog.week }));
    await waitFor(() => expect(setPause).toHaveBeenCalled());
    const [feedId, until] = vi.mocked(setPause).mock.calls[0] as [string, Date];
    expect(feedId).toBe("f1");
    expect(until.getTime() - Date.now()).toBeGreaterThan(6.9 * 24 * 3_600_000);
    await waitFor(() => expect(syncSources).toHaveBeenCalled());
  });

  it("resumes a paused source", async () => {
    await withSource();
    await deviceDb().sources.update("f1", { pausedUntil: new Date(Date.now() + 3_600_000) });
    await openSource();
    fireEvent.click(button(messages.source.resume));
    await waitFor(() => expect(setPause).toHaveBeenCalledWith("f1", null));
  });

  it("switches Update automatically (UPD-17)", async () => {
    await withSource();
    await openSource();
    fireEvent.click(screen.getByRole("switch", { name: messages.source.autoUpdate }));
    await waitFor(() => expect(setAutoUpdate).toHaveBeenCalledWith("f1", true));
  });

  it("says how many sounds are on the device until all are (MEDIA-14)", async () => {
    await withSource();
    await deviceDb().sources.update("f1", { url: null, origin: "repository" });
    const sounds = ["a", "b"].map((letter) => letter.repeat(64));
    await deviceDb().items.bulkPut(
      sounds.map((sha256, position) => ({
        feedId: "f1",
        itemId: `word-${position}`,
        position: 100 + position,
        revision: "sha256:1",
        kind: "vocab",
        policy: "memorize",
        content: {
          word: "word",
          translation: "Wort",
          language: "en",
          translationLanguage: "de",
          sound: { src: `media/${sha256}`, sha256 },
        },
        url: null,
      })),
    );
    await openSource();
    const store = (sha256: string) => deviceDb().media.put({ sha256 });
    await screen.findByText(messages.source.files(0, 2, "sounds", "arriving"));
    await store(sounds[0] ?? "");
    await screen.findByText(messages.source.files(1, 2, "sounds", "arriving"));
    await store(sounds[1] ?? "");
    await waitFor(() => expect(screen.queryByText(/on this device/)).toBeNull());
  });

  it("shows a source from a repository with its last upload and the switch (UP-9, UP-11)", async () => {
    await withSource();
    const uploadedAt = new Date("2026-12-25T09:00:00Z");
    await deviceDb().sources.update("f1", {
      url: null,
      origin: "repository",
      uploadedAt,
      autoUpdate: true,
    });
    await openSource();
    const m = messages.source;
    expect(screen.getByText(m.uploaded(uploadedAt))).toBeDefined();
    expect(screen.getByText(m.autoUpdateUploads.on)).toBeDefined();
    expect(button(m.export)).toBeDefined();
    // Only the repository changes it.
    expect(screen.queryByRole("button", { name: m.updateFromFile })).toBeNull();

    // The account keeps the switch; the device follows with its next read.
    vi.mocked(syncSources).mockImplementation(async () => {
      await deviceDb().sources.update("f1", { autoUpdate: false });
      return 0;
    });
    fireEvent.click(screen.getByRole("switch", { name: m.autoUpdate }));
    await waitFor(() => expect(setAutoUpdate).toHaveBeenCalledWith("f1", false));
    expect(await screen.findByText(m.autoUpdateUploads.off)).toBeDefined();
  });

  it("asks before removing, and says on Sources that it was removed (SRC-23)", async () => {
    await withSource();
    vi.mocked(syncSources).mockImplementation(async () => {
      await deviceDb().sources.delete("f1");
      return 0;
    });
    await openSource();
    fireEvent.click(button(messages.source.remove));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(
      within(dialog).getByRole("button", { name: messages.source.removeDialog.confirm }),
    );
    await waitFor(() => expect(removeSubscription).toHaveBeenCalledWith("f1"));
    expect(await screen.findByText(messages.sources.removed("Notes"))).toBeDefined();
    expect(screen.getByRole("heading", { level: 1, name: messages.nav.sources })).toBeDefined();
  });

  it("disables every change offline, and says so (SRC-25)", async () => {
    await withSource();
    online.mockReturnValue(false);
    await openSource();
    expect(screen.getByText(messages.source.offline)).toBeDefined();
    for (const name of [messages.source.pause, messages.source.remove]) {
      expect((button(name) as HTMLButtonElement).disabled).toBe(true);
    }
    expect(
      (screen.getByRole("switch", { name: messages.source.autoUpdate }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it("says so when a change can't reach the account, and changes nothing (SRC-19)", async () => {
    await withSource();
    vi.mocked(setAutoUpdate).mockRejectedValue(new Error("unreachable"));
    await openSource();
    fireEvent.click(screen.getByRole("switch", { name: messages.source.autoUpdate }));
    expect(await screen.findByText(messages.source.failed)).toBeDefined();
    expect(syncSources).not.toHaveBeenCalled();
  });
});

describe("updates (UPD-18 to UPD-22)", () => {
  const concept = (itemId: string, body: string): ItemRow => ({
    feedId: "f1",
    itemId,
    position: 0,
    revision: `sha256:${itemId}:${body}`,
    kind: "concept",
    policy: "memorize",
    content: { term: itemId, body },
    url: null,
  });
  const changes = describeChanges(
    "f1",
    "v1",
    "v2",
    [concept("Alpha", "The old explanation of alpha"), concept("Beta", "Beta")],
    [
      concept("Alpha", "Something else entirely, with none of the old words in it"),
      concept("Beta", "Beta"),
      concept("Gamma", "New"),
    ],
    new Set(["f1/Alpha/recall"]),
  );

  async function withUpdate() {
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
      itemCount: 2,
      origin: null,
      addedAt: new Date(),
      ...SOURCE_DEFAULTS,
      update: { versionId: "v2", added: 1, changed: 1, removed: 0, big: 1 },
    });
    vi.mocked(loadChanges).mockResolvedValue(changes);
    // Accepting clears the update, as reading the subscriptions would.
    vi.mocked(acceptUpdate).mockImplementation(async () => {
      await deviceDb().sources.update("f1", { versionId: "v2", update: null });
      return true;
    });
  }

  it("names the source on Today and marks Sources; Later hides the line but keeps the mark", async () => {
    await withUpdate();
    renderApp();
    expect(await screen.findByText(messages.today.updates(["Notes"]))).toBeDefined();
    expect(screen.getByRole("button", { name: messages.nav.sourcesMarked })).toBeDefined();
    fireEvent.click(button(messages.today.later));
    await waitFor(() => expect(screen.queryByText(messages.today.updates(["Notes"]))).toBeNull());
    expect(screen.getByRole("button", { name: messages.nav.sourcesMarked })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: messages.nav.sourcesMarked }));
    expect(
      await screen.findByText(messages.sources.detail(2, false, true), { exact: false }),
    ).toBeDefined();
  });

  it("updates from the Updates screen, starting over the big changes", async () => {
    await withUpdate();
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.today.review }));
    expect(
      await screen.findByRole("heading", { level: 1, name: messages.updates.title }),
    ).toBeDefined();
    expect(
      screen.getByText(messages.updates.counts({ added: 1, changed: 1, removed: 0 })),
    ).toBeDefined();
    expect(screen.getByText(messages.updates.big(1))).toBeDefined();
    fireEvent.click(button(messages.updates.update));
    await waitFor(() => expect(acceptUpdate).toHaveBeenCalledWith(changes, new Set(["Alpha"])));
    expect(await screen.findByText(messages.updates.upToDate("Notes"))).toBeDefined();
    expect(await screen.findByText(messages.updates.allUpToDate)).toBeDefined();
  });

  it("shows the changes, lets the user keep a big change's progress, and returns once updated", async () => {
    await withUpdate();
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.today.review }));
    fireEvent.click(await screen.findByRole("button", { name: messages.updates.showChanges }));
    expect(
      await screen.findByRole("heading", { level: 1, name: messages.changes.title("Notes") }),
    ).toBeDefined();
    expect(screen.getByRole("heading", { name: messages.changes.added(1) })).toBeDefined();
    expect(screen.getByText(messages.changes.bigChange)).toBeDefined();

    const keep = screen.getByRole("switch", { name: messages.changes.startOverFor("Alpha") });
    expect(keep.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(keep);
    fireEvent.click(button(messages.updates.update));
    await waitFor(() => expect(acceptUpdate).toHaveBeenCalledWith(changes, new Set()));
    expect(
      await screen.findByRole("heading", { level: 1, name: messages.updates.title }),
    ).toBeDefined();
    expect(screen.getByText(messages.updates.upToDate("Notes"))).toBeDefined();
  });

  it("opens a changed item in place, before and now", async () => {
    await withUpdate();
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.today.review }));
    fireEvent.click(await screen.findByRole("button", { name: messages.updates.showChanges }));
    fireEvent.click(await screen.findByRole("button", { name: /Alpha/ }));
    expect(await screen.findByText("The old explanation of alpha")).toBeDefined();
    expect(screen.getByText(messages.changes.before)).toBeDefined();
    expect(screen.getByText(messages.changes.now)).toBeDefined();
  });

  it("says that showing changes and updating need a connection (UPD-14, UPD-22)", async () => {
    await withUpdate();
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.today.review }));
    await screen.findByRole("heading", { level: 1, name: messages.updates.title });
    online.mockReturnValue(false);
    window.dispatchEvent(new Event("offline"));
    expect(await screen.findByText(messages.updates.offline)).toBeDefined();
    expect((button(messages.updates.update) as HTMLButtonElement).disabled).toBe(true);
    expect(loadChanges).not.toHaveBeenCalled();
  });

  it("says so when an update can't reach the account", async () => {
    await withUpdate();
    vi.mocked(acceptUpdate).mockRejectedValue(new Error("unreachable"));
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.today.review }));
    fireEvent.click(await screen.findByRole("button", { name: messages.updates.update }));
    expect(await screen.findByText(messages.updates.failed)).toBeDefined();
  });

  it("updates from the source screen too", async () => {
    await withUpdate();
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.nav.sourcesMarked }));
    fireEvent.click(await screen.findByRole("button", { name: /Notes/ }));
    expect(await screen.findByText(messages.source.updateAvailable)).toBeDefined();
    fireEvent.click(button(messages.updates.update));
    await waitFor(() => expect(acceptUpdate).toHaveBeenCalled());
    expect(await screen.findByText(messages.updates.upToDate("Notes"))).toBeDefined();
  });
});

describe("new sources from agents (HOST-6, HOST-18 to HOST-21, UPD-18)", () => {
  const hokusai: WaitingSourceRow = {
    feedId: "h",
    versionId: "h-v2",
    title: "Hokusai",
    author: "Claude",
    homepage: null,
    description: "The life and work of Katsushika Hokusai.",
    license: null,
    credits: null,
    itemCount: 5,
    skippedCount: 0,
    policyCounts: { study: 2, memorize: 3 },
    createdAt: new Date(2026, 11, 19, 9),
    putOff: false,
  };
  const git: WaitingSourceRow = {
    ...hokusai,
    feedId: "g",
    versionId: "g-v1",
    title: "Git commands",
    createdAt: new Date(2026, 11, 19, 10),
  };

  /** Adding moves the source to the user's sources, as the next read of the subscriptions would. */
  function addsAsTheReadWould() {
    vi.mocked(addWaitingSource).mockImplementation(async (feedId, versionId) => {
      const row = await deviceDb().waitingSources.get(feedId);
      if (!row) return false;
      await deviceDb().waitingSources.delete(feedId);
      await deviceDb().sources.put({
        feedId,
        url: null,
        origin: "agent",
        versionId,
        title: row.title,
        author: row.author,
        homepage: null,
        description: row.description,
        license: null,
        credits: null,
        itemCount: row.itemCount,
        addedAt: row.createdAt,
        ...SOURCE_DEFAULTS,
      });
      return true;
    });
  }

  it("names it on Today, lists it on Sources and marks Sources; Later hides the line but keeps the mark", async () => {
    await deviceDb().waitingSources.put(hokusai);
    renderApp();
    expect(await screen.findByText(messages.today.newSources(["Hokusai"]))).toBeDefined();
    fireEvent.click(button(messages.today.later));
    await waitFor(() =>
      expect(screen.queryByText(messages.today.newSources(["Hokusai"]))).toBeNull(),
    );
    fireEvent.click(button(messages.nav.sourcesMarked));
    expect(
      await screen.findByRole("heading", { name: messages.sources.newFromAgent }),
    ).toBeDefined();
    expect(screen.getByRole("button", { name: /Hokusai/ }).textContent).toContain(
      messages.sources.items(5),
    );
  });

  it("Review opens the one source's preview, and Add accepts the version it shows and returns to Sources (HOST-19, HOST-20)", async () => {
    await deviceDb().waitingSources.put(hokusai);
    addsAsTheReadWould();
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.today.review }));
    expect(
      await screen.findByRole("heading", { level: 1, name: messages.preview.newFromAgent }),
    ).toBeDefined();
    expect(screen.getByText(messages.preview.writtenByAgent(hokusai.createdAt))).toBeDefined();
    expect(screen.getByText(messages.preview.items(5, hokusai.policyCounts))).toBeDefined();
    // The preview reads the subscriptions, so it shows the newest version.
    expect(syncSources).toHaveBeenCalled();
    fireEvent.click(button(messages.preview.add));
    await waitFor(() => expect(addWaitingSource).toHaveBeenCalledWith("h", "h-v2"));
    expect(
      await screen.findByRole("heading", { level: 1, name: messages.nav.sources }),
    ).toBeDefined();
    // The list follows the device's data a moment after the screen opens; until
    // then, Hokusai is still among the new sources.
    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: messages.sources.newFromAgent })).toBeNull();
      expect(screen.getByRole("button", { name: /Hokusai/ })).toBeDefined();
    });
    expect(screen.queryByRole("button", { name: messages.nav.sourcesMarked })).toBeNull();

    // HOST-6: its screen says when the agent created it.
    fireEvent.click(screen.getByRole("button", { name: /Hokusai/ }));
    expect(await screen.findByText(messages.source.addedByAgent(hokusai.createdAt))).toBeDefined();
  });

  it("Review opens Sources for several, newest first (HOST-18, HOST-19)", async () => {
    await deviceDb().waitingSources.bulkPut([hokusai, git]);
    renderApp();
    expect(
      await screen.findByText(messages.today.newSources(["Git commands", "Hokusai"])),
    ).toBeDefined();
    fireEvent.click(button(messages.today.review));
    await screen.findByRole("heading", { name: messages.sources.newFromAgent });
    const rows = screen
      .getAllByRole("button", { name: /Git commands|Hokusai/ })
      .map((row) => row.textContent);
    expect(rows).toEqual([
      expect.stringContaining("Git commands"),
      expect.stringContaining("Hokusai"),
    ]);
  });

  it("asks before discarding, and says on Sources that it was discarded (HOST-21)", async () => {
    await deviceDb().waitingSources.put(hokusai);
    vi.mocked(removeHostedSource).mockImplementation(async () => {
      await deviceDb().waitingSources.clear();
    });
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.nav.sourcesMarked }));
    fireEvent.click(await screen.findByRole("button", { name: /Hokusai/ }));
    fireEvent.click(await screen.findByRole("button", { name: messages.preview.discard }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(messages.preview.discardDialog.body)).toBeDefined();
    fireEvent.click(
      within(dialog).getByRole("button", { name: messages.preview.discardDialog.confirm }),
    );
    await waitFor(() => expect(removeHostedSource).toHaveBeenCalledWith("h"));
    expect(await screen.findByText(messages.sources.discarded("Hokusai"))).toBeDefined();
  });

  it("disables Add and Discard offline, and says so (SRC-11)", async () => {
    await deviceDb().waitingSources.put(hokusai);
    online.mockReturnValue(false);
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.nav.sourcesMarked }));
    fireEvent.click(await screen.findByRole("button", { name: /Hokusai/ }));
    expect(await screen.findByText(messages.addSource.offline)).toBeDefined();
    expect((button(messages.preview.add) as HTMLButtonElement).disabled).toBe(true);
    expect((button(messages.preview.discard) as HTMLButtonElement).disabled).toBe(true);
    expect(syncSources).not.toHaveBeenCalled();
  });

  it("keeps the preview and says so when adding can't reach the account", async () => {
    await deviceDb().waitingSources.put(hokusai);
    vi.mocked(addWaitingSource).mockRejectedValue(new Error("unreachable"));
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.today.review }));
    fireEvent.click(await screen.findByRole("button", { name: messages.preview.add }));
    expect(await screen.findByText(messages.addSource.errors.failed)).toBeDefined();
    expect(
      screen.getByRole("heading", { level: 1, name: messages.preview.newFromAgent }),
    ).toBeDefined();
  });
});

describe("a course's lessons (CRS-7 to CRS-10, CRS-17)", () => {
  async function withCourse() {
    await deviceDb().sources.put({
      feedId: "c",
      url: "https://example.com/c.json",
      versionId: "v1",
      title: "How notablia works",
      author: null,
      homepage: null,
      description: null,
      license: null,
      credits: null,
      itemCount: 4,
      origin: null,
      addedAt: new Date(),
      ...SOURCE_DEFAULTS,
    });
    const item = (
      itemId: string,
      position: number,
      kind: string,
      policy: string,
      content: Record<string, unknown>,
    ) => ({
      feedId: "c",
      itemId,
      position,
      revision: `sha256:${itemId}`,
      kind,
      policy,
      content,
      url: null,
    });
    await deviceDb().items.bulkPut([
      item("one", 0, "lesson", "study", {
        title: "Spacing",
        unit: "Basics",
        steps: [
          { type: "text", body: "Reviews come back just before you forget." },
          { type: "practice", item: "spacing" },
        ],
      }),
      item("spacing", 1, "concept", "memorize", { term: "Spacing effect", body: "Spread out." }),
      item("two", 2, "lesson", "study", {
        title: "Ratings",
        steps: [{ type: "practice", item: "rating" }],
      }),
      item("rating", 3, "concept", "memorize", { term: "Rating", body: "How well." }),
    ]);
  }

  async function openCourse() {
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.nav.sources }));
    fireEvent.click(await screen.findByRole("button", { name: /How notablia works/ }));
    await screen.findByText(messages.lessons.progress(0, 2));
  }

  it("works through the first lesson from the source screen and records it at the end", async () => {
    await withCourse();
    await openCourse();
    expect(screen.getByRole("button", { name: /^2\. Ratings/ }).hasAttribute("disabled")).toBe(
      true,
    );
    fireEvent.click(button(messages.lessons.start));

    await screen.findByText("Reviews come back just before you forget.");
    expect(screen.getByText(messages.lesson.which(1, 2))).toBeDefined();
    expect(screen.queryByRole("navigation")).toBeNull();
    fireEvent.click(button(messages.lesson.continue));
    fireEvent.click(await screen.findByRole("button", { name: messages.session.showAnswer }));
    // Nothing is recorded before the lesson is finished (CRS-5).
    expect(await deviceDb().reviews.count()).toBe(0);
    fireEvent.click(await screen.findByRole("button", { name: /^Good/ }));

    await screen.findByText(messages.lesson.finished);
    expect(screen.getByText(messages.lesson.joined(1))).toBeDefined();
    expect(await deviceDb().reviews.count()).toBe(1);
    expect(await deviceDb().studyEvents.count()).toBe(1);
    fireEvent.click(button(messages.lesson.done));
    await screen.findByText(messages.lessons.progress(1, 2));
  });

  it("stays open when the device can't store it, and is finished with the next try (DEV-15)", async () => {
    await withCourse();
    await openCourse();
    fireEvent.click(button(messages.lessons.start));
    fireEvent.click(await screen.findByRole("button", { name: messages.lesson.continue }));
    fireEvent.click(await screen.findByRole("button", { name: messages.session.showAnswer }));
    vi.spyOn(deviceDb().studyEvents, "add").mockRejectedValueOnce(
      new DOMException("", "QuotaExceededError"),
    );
    fireEvent.click(await screen.findByRole("button", { name: /^Hard/ }));
    await screen.findByText(messages.lesson.unsaved);
    expect(screen.getByRole("heading", { name: "Spacing effect" })).toBeDefined();
    // Nothing of the lesson is kept, not even half of it (CRS-5).
    expect(await deviceDb().reviews.count()).toBe(0);
    expect(await deviceDb().cards.count()).toBe(0);
    await focused(await screen.findByRole("button", { name: /^Good/ }));

    // Missed this time: it comes once more (CRS-8), and nothing has failed since.
    fireEvent.click(screen.getByRole("button", { name: /^Again/ }));
    fireEvent.click(await screen.findByRole("button", { name: messages.session.showAnswer }));
    expect(screen.queryByText(messages.lesson.unsaved)).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: /^Good/ }));
    await screen.findByText(messages.lesson.finished);
    const reviews = await deviceDb().reviews.orderBy("ratedAt").toArray();
    expect(reviews.map((event) => event.rating).sort()).toEqual([1, 3]);
    expect(await deviceDb().studyEvents.count()).toBe(1);
  });

  it("opens the next lesson in place with Next lesson (CRS-9)", async () => {
    await withCourse();
    await openCourse();
    fireEvent.click(button(messages.lessons.start));
    fireEvent.click(await screen.findByRole("button", { name: messages.lesson.continue }));
    fireEvent.click(await screen.findByRole("button", { name: messages.session.showAnswer }));
    fireEvent.click(await screen.findByRole("button", { name: /^Good/ }));
    fireEvent.click(await screen.findByRole("button", { name: messages.lesson.nextLesson }));
    await screen.findByText(messages.lesson.which(2, 2));
    expect(screen.getByRole("heading", { name: "Rating" })).toBeDefined();
  });

  it("starts the course from Today, and Done returns there (CRS-14)", async () => {
    await withCourse();
    renderApp();
    expect(await screen.findByText(messages.lesson.which(1, 2))).toBeDefined();
    fireEvent.click(button(messages.lessons.start));
    fireEvent.click(await screen.findByRole("button", { name: messages.lesson.continue }));
    fireEvent.click(await screen.findByRole("button", { name: messages.session.showAnswer }));
    fireEvent.click(await screen.findByRole("button", { name: /^Good/ }));
    fireEvent.click(await screen.findByRole("button", { name: messages.lesson.done }));
    // The next lesson, and Continue now that one is finished.
    expect(await screen.findByText("Ratings")).toBeDefined();
    expect(button(messages.lessons.continue)).toBeDefined();
  });

  it("finds lessons in Search, and opens the next one (SEARCH-4, SEARCH-11, SEARCH-13)", async () => {
    await withCourse();
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.nav.search }));
    fireEvent.click(await screen.findByRole("radio", { name: messages.search.filters.study }));
    fireEvent.click(await screen.findByRole("button", { name: /^Ratings/ }));
    expect(await screen.findByText(messages.search.status.lesson(2, 2, "Locked"))).toBeDefined();
    expect(screen.queryByRole("button", { name: messages.search.openLesson })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Spacing/ }));
    expect(await screen.findByText(messages.search.status.lesson(1, 2, "Next"))).toBeDefined();
    fireEvent.click(button(messages.search.openLesson));
    expect(await screen.findByText("Reviews come back just before you forget.")).toBeDefined();
  });

  it("asks before leaving, and leaving keeps nothing (CRS-10)", async () => {
    await withCourse();
    await openCourse();
    fireEvent.click(button(messages.lessons.start));
    fireEvent.click(await screen.findByRole("button", { name: messages.lesson.leave }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(messages.lesson.leaveDialog.body)).toBeDefined();
    fireEvent.click(
      within(dialog).getByRole("button", { name: messages.lesson.leaveDialog.leave }),
    );
    await screen.findByText(messages.lessons.progress(0, 2));
    expect(await deviceDb().studyEvents.count()).toBe(0);
  });
});
