import { createScheduler, RATINGS, rateAndRecord, recordStudy } from "@notablia/scheduler";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import {
  type AccessToken,
  createAccessToken,
  loadAccessTokens,
  revokeAccessToken,
} from "./lib/access-tokens";
import { acceptUpdate, describeChanges, loadChanges } from "./lib/changes";
import {
  deviceDb,
  type ItemRow,
  PAUSED_INDEFINITELY,
  SOURCE_DEFAULTS,
  type WaitingSourceRow,
} from "./lib/db";
import { clearAccountData, recordMarks, recordReview } from "./lib/device-data";
import { syncSources } from "./lib/downloads";
import * as files from "./lib/export";
import * as media from "./lib/media";
import { changeSetting } from "./lib/settings";
import {
  addWaitingSource,
  previewFile,
  previewSource,
  removeHostedSource,
  removeSubscription,
  type SourcePreview,
  setAutoUpdate,
  setPause,
  subscribe,
} from "./lib/sources";
import * as start from "./lib/start";
import * as statistics from "./lib/statistics";
import * as sync from "./lib/sync";
import { eventsApi, isLoaded, markLoaded } from "./lib/sync";
import { messages } from "./messages/en";
import { SignedInApp } from "./signed-in-app";

vi.mock("./lib/sources", async (original) => ({
  ...(await original<typeof import("./lib/sources")>()),
  previewFile: vi.fn(),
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
async function openAccount(name: string) {
  const account = await screen.findByRole("button", { name: messages.accountMenu.name });
  act(() => account.focus());
  fireEvent.click(account);
  const item = within(screen.getByRole("dialog", { name: messages.accountMenu.name })).getByRole(
    "button",
    { name },
  );
  act(() => item.focus());
  fireEvent.click(item);
  await screen.findByRole("dialog", { name });
  return account;
}

async function openSearch() {
  const input = await screen.findByRole<HTMLInputElement>("searchbox", {
    name: messages.search.field,
  });
  fireEvent.click(input);
  act(() => input.focus());
  return input;
}

const field = () => screen.getByLabelText(messages.addSource.feedAddress) as HTMLInputElement;

function renderApp(onSignOut = () => {}) {
  return render(
    <SignedInApp
      user={{ id: "u1", name: "You", email: "you@gmail.com" }}
      onSignOut={onSignOut}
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

async function addNotes(feedId: string, title: string, itemCount = 0, addedAt = new Date()) {
  const db = deviceDb();
  await db.sources.put({
    feedId,
    title,
    itemCount,
    addedAt,
    url: `https://example.com/${feedId}.json`,
    versionId: "v1",
    author: null,
    homepage: null,
    description: null,
    license: null,
    credits: null,
    origin: null,
    ...SOURCE_DEFAULTS,
  });
  await db.items.bulkPut(
    Array.from({ length: itemCount }, (_, position) => ({
      feedId,
      itemId: `i${position}`,
      position,
      revision: `sha256:i${position}`,
      kind: "concept",
      policy: "memorize",
      content: { term: `${title} ${position}`, body: "An explanation" },
      url: null,
    })),
  );
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const nextPop = () =>
  new Promise<void>((resolve) =>
    window.addEventListener("popstate", () => resolve(), { once: true }),
  );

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
  vi.mocked(previewFile).mockReset();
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
    fireEvent.click(await screen.findByRole("button", { name: messages.home.add }));
    expect(screen.getByRole("heading", { name: messages.addSource.catalog })).toBeDefined();
  }

  it("opens its preview at once, and Add lists it in Library (SRC-6, SRC-9, CF-5, CF-7)", async () => {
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
    // Back on the home page, with the added source in Library (SRC-9).
    expect(await screen.findByText(messages.home.nothingNow)).toBeDefined();
    expect(subscribe).toHaveBeenCalledWith(sample);
    expect(await screen.findByText(sample.title)).toBeDefined();
    expect(screen.getByText(messages.sources.items(12))).toBeDefined();

    // CF-4: the catalog marks it "Added".
    fireEvent.click(screen.getByRole("button", { name: new RegExp(messages.library.add) }));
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
    fireEvent.click(await screen.findByRole("button", { name: messages.home.add }));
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
    expect(screen.getByRole("heading", { name: sample.title })).toBeDefined();
  });
});

describe("the home page and its panel", () => {
  it("HOME-17: offers common feeds and both ways to bring a source without one", async () => {
    renderApp();
    const m = messages.home;
    await screen.findByRole("heading", { name: m.firstDay });
    screen.getByRole("button", { name: new RegExp(`^${m.add}\\s*${sample.title}$`) });
    screen.getByRole("heading", { name: m.bringYourOwn });
    screen.getByRole("heading", { name: m.agent });
    screen.getByRole("button", { name: m.agentAction });
    screen.getByRole("heading", { name: m.fileOrAddress });
    fireEvent.click(button(m.fileOrAddressAction));
    screen.getByRole("dialog", { name: messages.addSource.title });
    screen.getByLabelText(messages.addSource.feedAddress);
  });

  it("HOME-4, HOME-17, CF-5: the first-day feed opens a preview directly, with no Back", async () => {
    vi.mocked(previewSource).mockResolvedValue({ ok: true, preview: sample });
    renderApp();
    fireEvent.click(
      await screen.findByRole("button", {
        name: new RegExp(`^${messages.home.add}\\s*${sample.title}$`),
      }),
    );
    const preview = within(screen.getByRole("dialog", { name: messages.addSource.title }));
    await preview.findByRole("heading", { name: sample.title });
    expect(previewSource).toHaveBeenCalledWith(sample.url);
    expect(preview.queryByRole("button", { name: messages.nav.back })).toBeNull();
  });

  it.each(["escape", "close"] as const)(
    "HOME-4, HOME-6: %s closes the whole panel and restores its opener",
    async (how) => {
      vi.mocked(previewSource).mockResolvedValue({ ok: true, preview: sample });
      renderApp();
      const opener = await screen.findByRole("button", { name: messages.home.add });
      expect(document.activeElement).toBe(document.body);
      act(() => opener.focus());
      fireEvent.click(opener);
      const add = screen.getByRole("dialog", { name: messages.addSource.title });
      await focused(within(add).getByRole("heading", { name: messages.addSource.title }));
      expect(within(add).queryByRole("button", { name: messages.nav.back })).toBeNull();
      expect(screen.queryByRole("heading", { name: messages.home.firstDay })).toBeNull();
      add.scrollTop = 90;
      fireEvent.click(within(add).getByRole("button", { name: new RegExp(sample.title) }));
      const preview = screen.getByRole("dialog", { name: messages.addSource.title });
      await within(preview).findByRole("heading", { name: sample.title });
      expect(screen.getAllByRole("dialog")).toHaveLength(1);
      await focused(within(preview).getByRole("heading", { name: messages.addSource.title }));
      expect(preview.scrollTop).toBe(0);
      expect(
        within(preview).getAllByRole("button", { name: messages.nav.back }).length,
      ).toBeGreaterThan(0);
      if (how === "close")
        fireEvent.click(within(preview).getByRole("button", { name: messages.nav.close }));
      else fireEvent.keyDown(document.activeElement ?? preview, { key: "Escape" });
      await screen.findByRole("heading", { name: messages.home.firstDay });
      expect(screen.queryByRole("dialog")).toBeNull();
      await focused(opener);
    },
  );

  it("HOME-5: browser Back returns to the preceding panel content, then to the page", async () => {
    vi.mocked(previewSource).mockResolvedValue({ ok: true, preview: sample });
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.home.add }));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${sample.title}`) }));
    await screen.findByRole("heading", { name: sample.title });
    history.back();
    await screen.findByRole("heading", { name: messages.addSource.catalog });
    const add = screen.getByRole("dialog", { name: messages.addSource.title });
    expect(within(add).queryByRole("button", { name: messages.nav.back })).toBeNull();
    history.back();
    await screen.findByRole("heading", { name: messages.home.firstDay });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it.each(["address", "file"] as const)(
    "HOME-4, HOME-5: a late %s check cannot open its preview after leaving Add",
    async (kind) => {
      const response = deferred<Awaited<ReturnType<typeof previewSource>>>();
      renderApp();
      fireEvent.click(await screen.findByRole("button", { name: messages.home.add }));
      const dialog = screen.getByRole("dialog", { name: messages.addSource.title });
      const m = messages.addSource;
      if (kind === "address") {
        vi.mocked(previewSource).mockReturnValueOnce(response.promise);
        fireEvent.change(field(), { target: { value: sample.url } });
        fireEvent.click(button(m.check));
        expect(previewSource).toHaveBeenCalledWith(sample.url);
      } else {
        vi.mocked(previewFile).mockReturnValueOnce(response.promise);
        const file = new File(["{}"], "learn.json");
        fireEvent.click(within(dialog).getByRole("button", { name: m.chooseFile }));
        const input = document.body.querySelector("input[type=file]");
        if (!input) throw new Error("Missing file chooser");
        fireEvent.change(input, { target: { files: [file] } });
        expect(previewFile).toHaveBeenCalledWith(file);
      }
      within(dialog).getByRole("button", { name: m.checking });
      const popped = nextPop();
      if (kind === "address") history.back();
      else {
        const backdrop = dialog.previousElementSibling;
        if (!backdrop) throw new Error("Missing panel backdrop");
        // Radix listens for outside pointer presses after the opening tick.
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 0));
        });
        await act(async () => {
          fireEvent.pointerDown(backdrop, { pointerType: "mouse", button: 0 });
          fireEvent.pointerUp(backdrop, { pointerType: "mouse", button: 0 });
          fireEvent.click(backdrop);
        });
        expect(screen.queryByRole("dialog")).toBeNull();
      }
      await act(() => popped);
      expect(screen.queryByRole("dialog")).toBeNull();
      fireEvent.click(button(messages.home.add));
      const reopened = within(screen.getByRole("dialog", { name: m.title }));
      expect(reopened.queryByRole("button", { name: m.checking })).toBeNull();
      reopened.getByRole("button", { name: m.check });
      reopened.getByRole("button", { name: m.chooseFile });
      await act(async () => response.resolve({ ok: true, preview: sample }));
      reopened.getByRole("heading", { name: m.catalog });
      expect(reopened.queryByRole("button", { name: messages.nav.back })).toBeNull();
    },
  );

  it("HOME-4, HOME-5, SRC-9: closing a pending Add twice closes once and a late success leaves Settings open", async () => {
    const response = deferred<void>();
    vi.mocked(subscribe).mockReturnValueOnce(response.promise);
    vi.mocked(previewSource).mockResolvedValueOnce({ ok: true, preview: sample });
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.home.add }));
    fireEvent.click(screen.getByRole("button", { name: new RegExp(sample.title) }));
    fireEvent.click(await screen.findByRole("button", { name: messages.preview.add }));
    screen.getByRole("button", { name: messages.preview.adding });
    const close = button(messages.nav.close);
    const go = vi.spyOn(history, "go");
    try {
      const popped = nextPop();
      act(() => {
        fireEvent.click(close);
        fireEvent.click(close);
      });
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(go.mock.calls).toEqual([[-2]]);
      await act(() => popped);
      await openAccount(messages.settings.title);
      await act(async () => response.resolve());
      expect(syncSources).toHaveBeenCalled();
      screen.getByRole("dialog", { name: messages.settings.title });
      expect(go.mock.calls).toEqual([[-2]]);
    } finally {
      go.mockRestore();
    }
  });

  it("HOME-3: dismissing the account menu by clicking Search leaves focus in Search", async () => {
    renderApp();
    const input = await screen.findByRole("searchbox", { name: messages.search.field });
    fireEvent.click(button(messages.accountMenu.name));
    screen.getByRole("dialog", { name: messages.accountMenu.name });
    const focusAccount = vi.spyOn(button(messages.accountMenu.name), "focus");
    fireEvent.pointerDown(input, { pointerType: "mouse" });
    act(() => input.focus());
    fireEvent.click(input);
    await screen.findByText(messages.search.noSources);
    expect(screen.queryByRole("dialog", { name: messages.accountMenu.name })).toBeNull();
    expect(focusAccount).not.toHaveBeenCalled();
    await focused(input);
  });

  it("HOME-6: restores focus to the account trigger after selecting Settings in its menu", async () => {
    renderApp();
    const account = await openAccount(messages.settings.title);
    const settings = screen.getByRole("dialog", { name: messages.settings.title });
    await focused(within(settings).getByRole("heading", { name: messages.settings.title }));
    fireEvent.click(within(settings).getByRole("button", { name: messages.nav.close }));
    await screen.findByRole("button", { name: messages.accountMenu.name });
    await focused(account);
  });
});

describe("Today and Library", () => {
  it("HOME-8, HOME-22: gives the mixed counts in order; Enter starts mixed learning only off controls and outside the panel", async () => {
    await addNotes("a", "Small notes", 1, new Date(2026, 11, 1));
    await addNotes("b", "Big notes", 3, new Date(2026, 11, 2));
    await addNotes("c", "Reference notes", 0, new Date(2026, 11, 3));
    renderApp();
    const today = within(await screen.findByRole("region", { name: messages.home.sections.today }));
    today.getByRole("heading", { name: messages.home.cards(4) });
    today.getByText(messages.home.whatTheyAre(0, 4, 0));
    expect(today.getAllByRole("listitem").map(({ textContent }) => textContent)).toEqual([
      "3 Big notesLearn",
      "1 Small notesLearn",
    ]);
    today.getByRole("button", { name: messages.sourceLearning.learnFor("Big notes") });
    today.getByRole("button", { name: messages.sourceLearning.learnFor("Small notes") });
    const learn = today.getByRole("button", { name: messages.home.startLearning });
    expect(today.getAllByRole("button")[0]).toBe(learn);
    const add = button(messages.home.add);
    act(() => add.focus());
    fireEvent.keyDown(add, { key: "Enter" });
    expect(learn.isConnected).toBe(true);
    fireEvent.click(add);
    screen.getByRole("dialog", { name: messages.addSource.title });
    fireEvent.keyDown(document.body, { key: "Enter" });
    screen.getByRole("dialog", { name: messages.addSource.title });
    fireEvent.click(button(messages.nav.close));
    await screen.findByRole("button", { name: messages.home.startLearning });
    await focused(add);
    act(() => add.blur());
    fireEvent.keyDown(document.body, { key: "Enter" });
    await screen.findByRole("button", { name: messages.session.showAnswer });
    expect(screen.queryByRole("region", { name: messages.home.sections.today })).toBeNull();
  });

  it("HOME-22: shows five sources and lets the user open and close the rest", async () => {
    await Promise.all(
      Array.from({ length: 6 }, (_, index) =>
        addNotes(`s${index}`, `Notes ${index}`, 1, new Date(2026, 11, 1 + index)),
      ),
    );
    renderApp();
    const today = within(await screen.findByRole("region", { name: messages.home.sections.today }));
    const last = messages.sourceLearning.learnFor("Notes 5");
    expect(today.getAllByRole("listitem")).toHaveLength(5);
    expect(today.queryByRole("button", { name: last })).toBeNull();
    fireEvent.click(today.getByRole("button", { name: messages.home.showSources(6) }));
    expect(today.getAllByRole("listitem")).toHaveLength(6);
    today.getByRole("button", { name: last });
    fireEvent.click(today.getByRole("button", { name: messages.home.hideSources }));
    expect(today.queryByRole("button", { name: last })).toBeNull();
  });

  it("SRC-27, HOME-22: the panel can start a source with no mixed count", async () => {
    await changeSetting("new-per-day", 1);
    await addNotes("a", "First notes", 1, new Date(2026, 11, 1));
    await addNotes("b", "Second notes", 3, new Date(2026, 11, 2));
    renderApp();
    const today = within(await screen.findByRole("region", { name: messages.home.sections.today }));
    const name = messages.sourceLearning.learnFor("Second notes");
    expect(today.queryByRole("button", { name })).toBeNull();
    const library = within(screen.getByRole("region", { name: messages.home.sections.library }));
    fireEvent.click(library.getByRole("button", { name: /Second notes/ }));
    const panel = within(await screen.findByRole("dialog", { name: "Second notes" }));
    fireEvent.click(await panel.findByRole("button", { name }));
    await screen.findByRole("heading", { name: "Second notes 0" });
    fireEvent.click(button(messages.session.endSession));
    await screen.findByRole("button", { name: messages.home.startLearning });
    expect(screen.queryByRole("dialog", { name: "Second notes" })).toBeNull();
    expect(await deviceDb().reviews.count()).toBe(0);
  });

  it("HOME-9, SRC-26: with every source paused there is no Start learning", async () => {
    await addNotes("a", "Paused notes", 1);
    await deviceDb().sources.update("a", { pausedUntil: PAUSED_INDEFINITELY });
    renderApp();
    await screen.findByRole("heading", { name: messages.home.nothingNow });
    screen.getByText(messages.today.allPaused);
    expect(screen.queryByRole("button", { name: messages.home.startLearning })).toBeNull();
  });

  it("HOME-9, SCH-13: distinguishes no answers yet from finished today and shows the next review", async () => {
    const now = new Date(2026, 11, 6, 12);
    vi.useFakeTimers({ toFake: ["Date"], now });
    try {
      await addNotes("a", "Notes", 1);
      const scheduler = await createScheduler();
      const at = new Date(2026, 11, 5, 12);
      const skillId = "a/i0/recall";
      const { event, card } = rateAndRecord(scheduler, {
        skillId,
        revision: "sha256:i0",
        card: undefined,
        rating: RATINGS.good,
        shownAt: at,
        ratedAt: at,
        utcOffset: -at.getTimezoneOffset(),
      });
      const dueAt = new Date(2026, 11, 7, 12);
      await recordReview(event, { ...card, dueAt });
      renderApp();
      await screen.findByRole("heading", { name: messages.home.nothingNow });
      screen.getByText(messages.today.nextReview({ when: "tomorrow" }));
      expect(screen.queryByRole("button", { name: messages.home.startLearning })).toBeNull();
      const answered = rateAndRecord(scheduler, {
        skillId,
        revision: "sha256:i0",
        card,
        rating: RATINGS.good,
        shownAt: now,
        ratedAt: now,
        utcOffset: -now.getTimezoneOffset(),
      });
      await act(() => recordReview(answered.event, { ...answered.card, dueAt }));
      await screen.findByRole("heading", { name: messages.home.done });
      screen.getByText(messages.today.nextReview({ when: "tomorrow" }));
      expect(screen.queryByRole("button", { name: messages.home.startLearning })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("HOME-14: filtering by source sort changes only the visible Library cards", async () => {
    await addNotes("a", "Git", 1);
    await addNotes("b", "Poems", 1);
    await deviceDb().items.update(["b", "i0"], {
      kind: "quote",
      policy: "resurface",
      content: { text: "A poem", work: { type: "book", title: "A book" } },
    });
    renderApp();
    const library = within(
      await screen.findByRole("region", { name: messages.home.sections.library }),
    );
    const m = messages.library;
    library.getByRole("button", { name: new RegExp(`${m.sorts.notes}.*Git`) });
    library.getByRole("button", { name: new RegExp(`${m.sorts.quotes}.*Poems`) });
    const sorts = within(library.getByRole("radiogroup", { name: m.sort }));
    fireEvent.click(sorts.getByRole("radio", { name: m.filters.quotes }));
    expect(library.queryByRole("button", { name: /Git/ })).toBeNull();
    library.getByRole("button", { name: /Poems/ });
    library.getByRole("button", { name: new RegExp(m.add) });
    fireEvent.click(sorts.getByRole("radio", { name: m.all }));
    library.getByRole("button", { name: /Git/ });
    library.getByRole("button", { name: /Poems/ });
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

describe("search in the bar", () => {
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

  const searchField = () => screen.getByRole("searchbox", { name: messages.search.field });
  const result = (name: string) =>
    within(screen.getByRole("radiogroup", { name: messages.search.choose })).getByRole("radio", {
      name: new RegExp(name),
    });
  const recorded = async () =>
    (await deviceDb().searchHistory.toArray()).map(({ itemId }) => itemId);

  it("offers Add a source without sources (SEARCH-10)", async () => {
    renderApp();
    await openSearch();
    await screen.findByText(messages.search.noSources);
    fireEvent.click(button(messages.library.add));
    screen.getByLabelText(messages.addSource.feedAddress);
  });

  it("shows the reference items on a first visit, then finds items as the user types (SEARCH-3, SEARCH-7, SEARCH-8)", async () => {
    await withNotes();
    renderApp();
    const field = await openSearch();
    await screen.findByText(messages.search.hint);
    result("git: undo things");
    result("HTTP status codes");
    expect(screen.queryByRole("radio", { name: /Broken access control/ })).toBeNull();
    fireEvent.change(field, { target: { value: "forbid" } });
    await screen.findByText(messages.search.count(1));
    result("HTTP status codes");
    fireEvent.change(field, { target: { value: "kubernetes" } });
    await screen.findByText(messages.search.nothing);
  });

  it("SEARCH-11 to SEARCH-14: previews the first result without recording; Enter and click record immediately", async () => {
    await withNotes();
    renderApp();
    const field = await openSearch();
    await screen.findByText(messages.search.hint);
    expect(result("git: undo things").getAttribute("aria-checked")).toBe("true");
    screen.getByText(messages.search.status.reference);
    screen.getByRole("cell", { name: "Discard changes" });
    expect(await recorded()).toEqual([]);

    fireEvent.keyDown(field, { key: "Enter" });
    await waitFor(async () => expect(await recorded()).toEqual(["git"]), { timeout: 500 });
    await focused(screen.getByRole("heading", { name: "git: undo things" }));
    fireEvent.click(result("HTTP status codes"));
    expect(result("git: undo things").getAttribute("aria-checked")).toBe("false");
    expect(result("HTTP status codes").getAttribute("aria-checked")).toBe("true");
    expect(screen.queryByRole("cell", { name: "Discard changes" })).toBeNull();
    screen.getByText("403 means Forbidden.");
    await waitFor(async () => expect(await recorded()).toEqual(["git", "http"]), { timeout: 500 });
    expect(await deviceDb().cards.count()).toBe(0);
    expect(await deviceDb().reviews.count()).toBe(0);
  });

  it("SCH-31: takes a marked item back, and its status takes the focus; a full device says so", async () => {
    await withNotes();
    const markedAt = new Date(Date.now() - 1000);
    await recordMarks(
      [{ skills: ["a/access/recall"], revision: "sha256:access" }],
      "mark",
      markedAt,
    );
    renderApp();
    const field = await openSearch();
    await screen.findByText(messages.search.hint);
    fireEvent.change(field, { target: { value: "broken access" } });
    fireEvent.click(await screen.findByRole("radio", { name: /Broken access control/ }));
    await screen.findByText(messages.search.status.marked);

    vi.spyOn(deviceDb().markEvents, "bulkAdd").mockRejectedValueOnce(new Error("full"));
    fireEvent.click(button(messages.search.learnAgain));
    await screen.findByText(messages.session.markUnsaved);
    fireEvent.click(button(messages.search.learnAgain));
    const status = await screen.findByText(messages.search.status.new);
    await focused(screen.getByRole("group", { name: status.textContent ?? "" }));
    expect(screen.queryByRole("button", { name: messages.search.learnAgain })).toBeNull();
    expect(screen.queryByText(messages.session.markUnsaved)).toBeNull();
    expect((await deviceDb().markEvents.toArray()).map(({ kind }) => kind).sort()).toEqual([
      "mark",
      "unmark",
    ]);

    // The opposite takes its place; starting over is the panel's.
    fireEvent.click(button(messages.session.neverAskAgain));
    await focused(await screen.findByRole("group", { name: messages.search.status.marked }));
    expect(await deviceDb().marked.count()).toBe(1);
    expect(screen.queryByRole("button", { name: messages.startOver.action })).toBeNull();
  });

  it("SCH-31: offers no mark for a reference item", async () => {
    await withNotes();
    renderApp();
    await openSearch();
    await screen.findByText(messages.search.hint);
    fireEvent.click(result("HTTP status codes"));
    await screen.findByText(messages.search.status.reference);
    expect(screen.queryByRole("button", { name: messages.session.neverAskAgain })).toBeNull();
  });

  it("SEARCH-12: clicking the already previewed first result records it", async () => {
    await withNotes();
    renderApp();
    await openSearch();
    await screen.findByText(messages.search.hint);
    expect(await recorded()).toEqual([]);
    fireEvent.click(result("git: undo things"));
    await waitFor(async () => expect(await recorded()).toEqual(["git"]), { timeout: 500 });
  });

  it("SEARCH-11, SEARCH-12: arrows choose with focus in the field and record only after one second", async () => {
    await withNotes();
    renderApp();
    const field = await openSearch();
    await screen.findByText(messages.search.hint);
    const scroll = vi.spyOn(result("HTTP status codes"), "scrollIntoView");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      fireEvent.keyDown(field, { key: "ArrowDown" });
      expect(document.activeElement).toBe(field);
      expect(scroll).toHaveBeenCalledWith({ block: "nearest" });
      expect(result("HTTP status codes").getAttribute("aria-checked")).toBe("true");
      screen.getByText("403 means Forbidden.");
      vi.advanceTimersByTime(999);
      expect(await recorded()).toEqual([]);
      fireEvent.keyDown(field, { key: "ArrowUp" });
      expect(document.activeElement).toBe(field);
      expect(result("git: undo things").getAttribute("aria-checked")).toBe("true");
      vi.advanceTimersByTime(999);
      expect(await recorded()).toEqual([]);
      vi.advanceTimersByTime(1);
    } finally {
      scroll.mockRestore();
      vi.useRealTimers();
    }
    await waitFor(async () => expect(await recorded()).toEqual(["git"]));
    fireEvent.keyDown(field, { key: "Escape" });
    expect(screen.queryByRole("radiogroup", { name: messages.search.choose })).toBeNull();
    expect(document.activeElement).toBe(field);
  });

  it("SEARCH-11: slash focuses search, but not from a text field or an open dialog", async () => {
    await withNotes();
    renderApp();
    const field = await screen.findByRole("searchbox", { name: messages.search.field });
    const otherField = document.createElement("textarea");
    document.body.append(otherField);
    try {
      otherField.focus();
      fireEvent.keyDown(otherField, { key: "/" });
      expect(document.activeElement).toBe(otherField);
    } finally {
      otherField.remove();
    }
    fireEvent.keyDown(document.body, { key: "/" });
    expect(document.activeElement).toBe(field);
    await screen.findByText(messages.search.hint);
    fireEvent.keyDown(field, { key: "Escape" });
    fireEvent.click(button(messages.home.add));
    const heading = within(
      screen.getByRole("dialog", { name: messages.addSource.title }),
    ).getByRole("heading", { name: messages.addSource.title });
    await focused(heading);
    fireEvent.keyDown(heading, { key: "/" });
    expect(document.activeElement).toBe(heading);
  });

  it("filters by policy, and lists a policy's items with nothing typed (SEARCH-4, SEARCH-9)", async () => {
    await withNotes();
    renderApp();
    await openSearch();
    fireEvent.click(await screen.findByRole("radio", { name: messages.search.filters.memorize }));
    await screen.findByText(messages.search.count(1));
    result("Broken access control");
    expect(screen.queryByRole("radio", { name: /git: undo things/ })).toBeNull();
  });

  it("SEARCH-11, SEARCH-15, HOME-8: Enter on result text never starts a session and Escape preserves the query", async () => {
    await withNotes();
    renderApp();
    const field = await openSearch();
    fireEvent.change(field, { target: { value: "forbid" } });
    const text = await screen.findByText("403 means Forbidden.");
    // Clicking unlinked text can leave no active control, though search is still open.
    fireEvent.pointerDown(text, { pointerType: "mouse" });
    act(() => field.blur());
    fireEvent.click(text);
    expect(document.activeElement).toBe(document.body);
    fireEvent.keyDown(document.body, { key: "Enter" });
    screen.getByRole("radiogroup", { name: messages.search.choose });
    expect(screen.queryByRole("button", { name: messages.session.showAnswer })).toBeNull();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("radiogroup", { name: messages.search.choose })).toBeNull();
    expect(field.value).toBe("forbid");
    await focused(field);
    fireEvent.click(field);
    expect(fireEvent.keyDown(field, { key: "Escape" })).toBe(false);
    expect(field.value).toBe("forbid");
    expect(screen.queryByRole("radiogroup", { name: messages.search.choose })).toBeNull();
  });

  it("keeps the query, filter and chosen result when closed and reopened (SEARCH-15)", async () => {
    await withNotes();
    renderApp();
    const field = await openSearch();
    fireEvent.click(await screen.findByRole("radio", { name: messages.search.filters.reference }));
    fireEvent.change(field, { target: { value: "security" } });
    await screen.findByText(messages.search.count(2));
    expect(result("git: undo things").getAttribute("aria-checked")).toBe("true");
    fireEvent.click(await screen.findByRole("radio", { name: /HTTP status codes/ }));
    fireEvent.keyDown(searchField(), { key: "Escape" });
    expect(screen.queryByRole("radiogroup", { name: messages.search.choose })).toBeNull();
    fireEvent.click(searchField());
    expect(field.value).toBe("security");
    expect(
      screen
        .getByRole("radio", { name: messages.search.filters.reference })
        .getAttribute("aria-checked"),
    ).toBe("true");
    expect(result("HTTP status codes").getAttribute("aria-checked")).toBe("true");
  });
});

describe("Progress on the home page", () => {
  it("HOME-2: bar links scroll and focus their section without history, and Progress is current at the end", async () => {
    await addNotes("f1", "Notes", 1);
    const at = new Date();
    await deviceDb().reviews.add({
      id: "record",
      skillId: "f1/i0/recall",
      revision: "sha256:i0",
      rating: 3,
      shownAt: at,
      ratedAt: at,
      utcOffset: -at.getTimezoneOffset(),
    });
    renderApp();
    const m = messages.home.sections;
    await screen.findByRole("heading", { name: m.progress });
    const nav = within(screen.getByRole("navigation", { name: messages.home.onThisPage }));
    const link = (name: string) => nav.getByRole("link", { name });
    const library = screen.getByRole("region", { name: m.library });
    const progress = screen.getByRole("region", { name: m.progress });
    const scrollLibrary = vi.spyOn(library, "scrollIntoView");
    const scrollProgress = vi.spyOn(progress, "scrollIntoView");
    const rect = vi
      .spyOn(progress, "getBoundingClientRect")
      .mockReturnValue(new DOMRect(0, window.innerHeight * 0.75));
    const height = vi
      .spyOn(Element.prototype, "scrollHeight", "get")
      .mockReturnValue(window.innerHeight + 300);
    const push = vi.spyOn(history, "pushState");
    const before = window.location.href;
    vi.stubGlobal("scrollY", 300);
    try {
      fireEvent.click(link(m.library));
      expect(scrollLibrary).toHaveBeenCalledOnce();
      await focused(screen.getByRole("heading", { name: m.library }));
      fireEvent.scroll(window);
      expect(link(m.library).getAttribute("aria-current")).toBe("true");
      expect(link(m.progress).hasAttribute("aria-current")).toBe(false);
      fireEvent.wheel(window);
      fireEvent.scroll(window);
      expect(link(m.progress).getAttribute("aria-current")).toBe("true");
      expect(link(m.library).hasAttribute("aria-current")).toBe(false);
      fireEvent.click(link(m.progress));
      expect(scrollProgress).toHaveBeenCalledOnce();
      await focused(screen.getByRole("heading", { name: m.progress }));
      expect(window.location.href).toBe(before);
      expect(push).not.toHaveBeenCalled();
    } finally {
      rect.mockRestore();
      height.mockRestore();
      push.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("HOME-16: Progress waits for a new Today read on return from a session", async () => {
    await addNotes("f1", "Notes", 1);
    const { readStart } = start;
    const next = deferred<void>();
    let hold = false;
    const todayRead = vi.spyOn(start, "readStart").mockImplementation(async (...args) => {
      if (hold) await next.promise;
      return readStart(...args);
    });
    const progressRead = vi.spyOn(statistics, "readStatistics");
    try {
      renderApp();
      fireEvent.click(await screen.findByRole("button", { name: messages.home.startLearning }));
      const end = await screen.findByRole("button", { name: messages.session.endSession });
      progressRead.mockClear();
      todayRead.mockClear();
      hold = true;
      fireEvent.click(end);
      await screen.findByRole("heading", { name: messages.home.sections.today });
      await waitFor(() => expect(todayRead).toHaveBeenCalled());
      expect(progressRead).not.toHaveBeenCalled();
      hold = false;
      await act(async () => next.resolve());
      await waitFor(() => expect(progressRead).toHaveBeenCalled());
    } finally {
      todayRead.mockRestore();
      progressRead.mockRestore();
    }
  });
  it("appears after a rating, offline too, and follows events that arrive on the device (STAT-1, STAT-2)", async () => {
    online.mockReturnValue(false);
    await addNotes("f1", "Notes");
    renderApp();
    await screen.findByRole("heading", { name: messages.home.sections.today });
    expect(screen.queryByRole("heading", { name: messages.home.sections.progress })).toBeNull();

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
    screen.getByRole("heading", { name: messages.home.sections.progress });
  });
});

describe("ACC-11: sign out while learning", () => {
  it("shows a failed save warning over a session started while progress was saving", async () => {
    await addNotes("f1", "Notes", 1);
    const at = new Date();
    await deviceDb().reviews.add({
      id: "unsaved",
      skillId: "f1/other/recall",
      revision: "sha256:other",
      rating: 3,
      shownAt: at,
      ratedAt: at,
      utcOffset: -at.getTimezoneOffset(),
      unsaved: 1,
    });
    const response = deferred<boolean>();
    const save = vi.spyOn(sync, "saveBeforeSignOut").mockReturnValue(response.promise);
    const onSignOut = vi.fn();
    try {
      renderApp(onSignOut);
      const account = await screen.findByRole("button", { name: messages.accountMenu.name });
      fireEvent.click(account);
      await screen.findByText(messages.sync.saving(1));
      fireEvent.click(button(messages.signedIn.signOut));
      await screen.findByText(messages.signedIn.saving);
      fireEvent.click(button(messages.home.startLearning));
      const session = await screen.findByRole("button", { name: messages.session.showAnswer });
      await act(async () => response.resolve(false));
      const warning = await screen.findByRole("alertdialog", {
        name: messages.signOutWarning.title,
      });
      within(warning).getByText(messages.signOutWarning.body(1));
      expect(session.isConnected).toBe(true);
      expect(onSignOut).not.toHaveBeenCalled();
      fireEvent.click(within(warning).getByRole("button", { name: messages.dialog.cancel }));
      await screen.findByRole("button", { name: messages.session.showAnswer });
      expect(onSignOut).not.toHaveBeenCalled();
    } finally {
      save.mockRestore();
    }
  });
});

describe("Settings and Agents panels", () => {
  it("shows the settings with their defaults, and a change applies at once (SET-1, SET-3, SET-6)", async () => {
    renderApp();
    await openAccount(messages.settings.title);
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
    await openAccount(messages.settings.title);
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
    await openAccount(messages.accountMenu.agents);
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
    await openAccount(messages.accountMenu.agents);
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
    await openAccount(messages.accountMenu.agents);
    fireEvent.click(await screen.findByRole("button", { name: t.revokeLabel(token.name) }));
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: t.revoke }),
    );
    expect(await screen.findByText(t.failed)).toBeDefined();
    expect(screen.getByRole("button", { name: t.revokeLabel(token.name) })).toBeDefined();
  });

  it("creates a token, and Done returns to Agents, which reads the tokens again (MCP-3, MCP-8)", async () => {
    vi.mocked(createAccessToken).mockResolvedValue({ ok: true, token: "notablia_0123" });
    renderApp();
    await openAccount(messages.accountMenu.agents);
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

  it("says it is loading, without the bar, and shows Today once the account's data is on the device", async () => {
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
    expect(await screen.findByText(messages.home.firstDay)).toBeDefined();
    expect(screen.getByRole("banner")).toBeDefined();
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
    expect(await screen.findByText(messages.home.firstDay)).toBeDefined();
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
    expect(await screen.findByText(messages.home.firstDay)).toBeDefined();
  });

  it("fails when the sources can't be downloaded either", async () => {
    vi.mocked(syncSources).mockRejectedValueOnce(new Error("offline"));
    renderApp();
    expect(await screen.findByText(messages.firstLoad.failed)).toBeDefined();
  });
});

describe("the source panel (SRC-20 to SRC-25)", () => {
  async function withSource() {
    await deviceDb().sources.put({
      feedId: "f1",
      url: "https://example.com/learn.json",
      versionId: "v1",
      title: "Field notes",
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
    const library = within(
      await screen.findByRole("region", { name: messages.home.sections.library }),
    );
    const opener = library.getByRole("button", { name: /Field notes/ });
    act(() => opener.focus());
    fireEvent.click(opener);
    const panel = await screen.findByRole("dialog", { name: "Field notes" });
    await within(panel).findByText(messages.source.by("notablia"));
  }

  it("HOME-4, SRC-20: opens from its Library card and closes back to it without Back", async () => {
    await withSource();
    await openSource();
    expect(screen.getByText(messages.source.by("notablia"))).toBeDefined();
    expect(screen.getByText("https://example.com/learn.json")).toBeDefined();
    expect(screen.queryByRole("button", { name: messages.nav.back })).toBeNull();
    fireEvent.click(button(messages.nav.close));
    await screen.findByRole("heading", { name: messages.home.sections.library });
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

  it("keeps the focus on Resume, now Pause, and never loads in between (SRC-20, DS-12)", async () => {
    await addNotes("f1", "Field notes", 2);
    await deviceDb().sources.update("f1", {
      author: "notablia",
      pausedUntil: new Date(Date.now() + 3_600_000),
    });
    // The read of the subscriptions puts the change on the device, as the real one does.
    vi.mocked(syncSources).mockImplementation(async () => {
      await deviceDb().sources.update("f1", { pausedUntil: null });
      return 0;
    });
    await openSource();
    const panel = within(screen.getByRole("dialog", { name: "Field notes" }));
    // Each change of the page keeps what it added, so a text shown for a moment is seen too.
    const added: string[] = [];
    const page = new MutationObserver((records) => {
      for (const { addedNodes } of records) {
        for (const node of addedNodes) added.push(node.textContent ?? "");
      }
    });
    page.observe(document.body, { childList: true, subtree: true });
    onTestFinished(() => page.disconnect());
    const resume = button(messages.source.resume);
    act(() => resume.focus());
    fireEvent.click(resume);
    await panel.findByRole("button", { name: messages.sourceLearning.learnFor("Field notes") });
    expect(added.filter((text) => text.includes(messages.sourceLearning.loading))).toEqual([]);
    expect(button(messages.source.pause)).toBe(resume);
    expect(document.activeElement).toBe(resume);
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

  it("asks before removing, and shows a notice and focuses Library after its opener disappears (SRC-23, HOME-6)", async () => {
    await withSource();
    await addNotes("another", "Ideas");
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
    expect(await screen.findByText(messages.sources.removed("Field notes"))).toBeDefined();
    const library = await screen.findByRole("heading", { name: messages.home.sections.library });
    await waitFor(() => expect(screen.queryByRole("button", { name: /Field notes/ })).toBeNull());
    await focused(library);
    expect(
      screen.getByRole("heading", {
        name: messages.home.sections.library,
        description: messages.sources.removed("Field notes"),
      }),
    ).toBe(library);
    fireEvent.click(button(messages.home.add));
    fireEvent.click(button(messages.nav.close));
    await screen.findByRole("heading", { name: messages.home.sections.library });
    expect(screen.queryByText(messages.sources.removed("Field notes"))).toBeNull();
  });

  it("HOME-4, HOME-5, SRC-23: Escape leaves a removal running, without closing Add when it finishes", async () => {
    const response = deferred<void>();
    await withSource();
    await addNotes("other", "Ideas");
    vi.mocked(removeSubscription).mockReturnValueOnce(response.promise);
    vi.mocked(syncSources).mockImplementationOnce(async () => {
      await deviceDb().sources.delete("f1");
      return 0;
    });
    await openSource();
    fireEvent.click(button(messages.source.remove));
    const confirm = screen.getByRole("alertdialog");
    fireEvent.click(
      within(confirm).getByRole("button", { name: messages.source.removeDialog.confirm }),
    );
    expect(removeSubscription).toHaveBeenCalledWith("f1");
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    const popped = nextPop();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    await act(() => popped);
    fireEvent.click(button(messages.home.add));
    await act(async () => response.resolve());
    await waitFor(() => expect(syncSources).toHaveBeenCalled());
    screen.getByRole("dialog", { name: messages.addSource.title });
    expect(await deviceDb().sources.get("f1")).toBeUndefined();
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

  it("UPD-18, UPD-19: Later hides the waiting line but the source card still says Update", async () => {
    await withUpdate();
    renderApp();
    await screen.findByText(messages.today.updates(["Notes"]));
    const card = () =>
      within(screen.getByRole("region", { name: messages.home.sections.library })).getByRole(
        "button",
        { name: /Notes/ },
      );
    within(card()).getByText(messages.library.update);
    fireEvent.click(button(messages.today.later));
    await waitFor(() => expect(screen.queryByText(messages.today.updates(["Notes"]))).toBeNull());
    within(card()).getByText(messages.library.update);
  });

  it("UPD-21, HOME-6: updates the final source and goes back to the Today heading", async () => {
    await withUpdate();
    renderApp();
    const review = await screen.findByRole("button", { name: messages.today.review });
    act(() => review.focus());
    fireEvent.click(review);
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
    fireEvent.click(button(messages.updates.backToHome));
    await focused(await screen.findByRole("heading", { name: messages.home.sections.today }));
    expect(screen.queryByRole("button", { name: messages.today.review })).toBeNull();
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

  it("updates from the source panel too", async () => {
    await withUpdate();
    renderApp();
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

  it("HOME-17, HOST-18, HOST-19: lists a waiting source above the first-day offer; Later hides only its waiting line", async () => {
    await deviceDb().waitingSources.put(hokusai);
    renderApp();
    expect(await screen.findByText(messages.today.newSources(["Hokusai"]))).toBeDefined();
    fireEvent.click(button(messages.today.later));
    await waitFor(() =>
      expect(screen.queryByText(messages.today.newSources(["Hokusai"]))).toBeNull(),
    );
    const title = screen.getByRole("heading", { level: 1, name: messages.home.firstDay });
    const waiting = screen.getByRole("heading", { name: messages.sources.newFromAgent });
    const feed = screen.getByRole("button", {
      name: new RegExp(`^${messages.home.add}\\s*${sample.title}$`),
    });
    expect(title.compareDocumentPosition(waiting) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(waiting.compareDocumentPosition(feed) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    screen.getByRole("button", {
      name: new RegExp(`^${hokusai.title}\\s*${messages.sources.items(5)}$`),
    });
  });

  it("Review opens the one source's preview, and Add accepts the version it shows and returns to Library (HOST-19, HOST-20)", async () => {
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
      await screen.findByRole("heading", { name: messages.home.sections.library }),
    ).toBeDefined();
    // The list follows the device's data a moment after the screen opens; until
    // then, Hokusai is still among the new sources.
    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: messages.sources.newFromAgent })).toBeNull();
      expect(screen.getByRole("button", { name: /Hokusai/ })).toBeDefined();
    });
    expect(screen.queryByText(messages.today.newSources(["Hokusai"]))).toBeNull();

    // HOST-6: its screen says when the agent created it.
    fireEvent.click(screen.getByRole("button", { name: /Hokusai/ }));
    expect(await screen.findByText(messages.source.addedByAgent(hokusai.createdAt))).toBeDefined();
  });

  it("Review focuses the new sources heading for several, newest first (HOST-18, HOST-19)", async () => {
    await deviceDb().waitingSources.bulkPut([hokusai, git]);
    renderApp();
    expect(
      await screen.findByText(messages.today.newSources(["Git commands", "Hokusai"])),
    ).toBeDefined();
    fireEvent.click(button(messages.today.review));
    await focused(await screen.findByRole("heading", { name: messages.sources.newFromAgent }));
    const rows = screen
      .getAllByRole("button", { name: /Git commands|Hokusai/ })
      .map((row) => row.textContent);
    expect(rows).toEqual([
      expect.stringContaining("Git commands"),
      expect.stringContaining("Hokusai"),
    ]);
  });

  it("asks before discarding, and shows a notice that it was discarded (HOST-21)", async () => {
    await deviceDb().waitingSources.put(hokusai);
    vi.mocked(removeHostedSource).mockImplementation(async () => {
      await deviceDb().waitingSources.clear();
    });
    renderApp();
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

  it("HOME-12: starts with Today's course, lets the user choose, and falls back to the last added paused course", async () => {
    await withCourse();
    await deviceDb().sources.update("c", { addedAt: new Date(2026, 11, 1) });
    await addNotes("second", "Another course", 1, new Date(2026, 11, 2));
    await deviceDb().items.update(["second", "i0"], {
      kind: "lesson",
      policy: "study",
      content: { title: "A second topic", steps: [{ type: "text", body: "Read this" }] },
    });
    await deviceDb().sources.update("second", { pausedUntil: PAUSED_INDEFINITELY });
    const first = renderApp();
    const course = async () =>
      within(await screen.findByRole("radiogroup", { name: messages.home.course }));
    expect(
      (await course())
        .getByRole("radio", { name: "How notablia works" })
        .getAttribute("aria-checked"),
    ).toBe("true");
    fireEvent.click((await course()).getByRole("radio", { name: "Another course" }));
    expect(
      (await course()).getByRole("radio", { name: "Another course" }).getAttribute("aria-checked"),
    ).toBe("true");
    screen.getByRole("heading", { name: "A second topic" });
    first.unmount();
    await deviceDb().sources.update("c", { pausedUntil: PAUSED_INDEFINITELY });
    renderApp();
    expect(
      (await course()).getByRole("radio", { name: "Another course" }).getAttribute("aria-checked"),
    ).toBe("true");
    screen.getByRole("heading", { name: "A second topic" });
  });

  async function openCourse() {
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: /How notablia works/ }));
    const course = await screen.findByRole("dialog", { name: "How notablia works" });
    await within(course).findByText(messages.lessons.progress(0, 2));
  }

  it("works through the first lesson from the source panel and records it at the end", async () => {
    await withCourse();
    await openCourse();
    expect(
      screen
        .getByRole("button", {
          name: (name) => name.startsWith(messages.lessons.row(2, "Ratings")),
        })
        .hasAttribute("disabled"),
    ).toBe(true);
    fireEvent.click(button(messages.lessons.start));

    await screen.findByText("Reviews come back just before you forget.");
    expect(screen.getByText(messages.lesson.which(1, 2))).toBeDefined();
    expect(screen.queryByRole("navigation")).toBeNull();
    fireEvent.click(button(messages.lesson.continue));
    fireEvent.click(await screen.findByRole("button", { name: messages.session.showAnswer }));
    // Nothing is recorded before the lesson is finished (CRS-5).
    expect(await deviceDb().reviews.count()).toBe(0);
    fireEvent.click(
      await screen.findByRole("button", { name: new RegExp(`^${messages.session.ratings[3]}`) }),
    );

    await screen.findByText(messages.lesson.finished);
    expect(screen.getByText(messages.lesson.joined(1))).toBeDefined();
    expect(await deviceDb().reviews.count()).toBe(1);
    expect(await deviceDb().studyEvents.count()).toBe(1);
    fireEvent.click(button(messages.lesson.done));
    const course = await screen.findByRole("dialog", { name: "How notablia works" });
    await within(course).findByText(messages.lessons.progress(1, 2));
  });

  it("starts over with a course: its lessons and items are new, a marked item stays (SRC-47 to SRC-49, CRS-20)", async () => {
    await withCourse();
    const at = new Date(Date.now() - 60_000);
    const study = recordStudy({
      ...{ skillId: "c/one/study", revision: "sha256:one", studiedAt: at, utcOffset: 60 },
    });
    await deviceDb().studyEvents.add(study);
    const scheduler = await createScheduler();
    await deviceDb().cards.bulkPut(
      ["c/spacing/recall", "c/rating/recall"].map((skill) =>
        scheduler.rate(scheduler.newCard(skill, at), 3, at),
      ),
    );
    await recordMarks([{ skills: ["c/rating/recall"], revision: "sha256:rating" }], "mark", at);
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: /How notablia works/ }));
    const course = await screen.findByRole("dialog", { name: "How notablia works" });
    await within(course).findByText(messages.lessons.progress(1, 2));

    // Offline, this still works, and nothing else on the source does (SRC-25).
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event("offline")));
    fireEvent.click(await screen.findByRole("button", { name: messages.startOver.action }));
    const question = await screen.findByRole("alertdialog", {
      name: "Start over with How notablia works?",
      description:
        "1 item loses its schedule and is new again. 1 finished lesson is unfinished again, so you start from the first one. 1 item you marked Never ask again stays as it is. This can't be undone.",
    });
    expect(document.activeElement).toBe(
      within(question).getByRole("button", { name: messages.dialog.cancel }),
    );
    const bulkDelete = vi.spyOn(deviceDb().cards, "bulkDelete");
    bulkDelete.mockRejectedValueOnce(new DOMException("", "QuotaExceededError"));
    fireEvent.click(within(question).getByRole("button", { name: messages.startOver.action }));
    await screen.findByText(messages.session.markUnsaved);
    expect(await deviceDb().resetEvents.count()).toBe(0);

    fireEvent.click(button(messages.startOver.action));
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: messages.startOver.action,
      }),
    );
    await screen.findByText(messages.startOver.source.done("How notablia works"));
    await focused(screen.getByRole("heading", { name: "How notablia works", level: 1 }));
    await within(course).findByText(messages.lessons.progress(0, 2));
    within(course).getByRole("button", { name: messages.lessons.start });
    expect(screen.queryByRole("button", { name: messages.startOver.action })).toBeNull();
    expect((await deviceDb().cards.toArray()).map(({ cardId }) => cardId)).toEqual([
      "c/rating/recall",
    ]);
    expect(await deviceDb().marked.count()).toBe(1);
    expect((await deviceDb().resetEvents.toArray()).map(({ skillId }) => skillId).sort()).toEqual([
      "c/one/study",
      "c/spacing/recall",
    ]);
  });

  it("starts over with a paused course, which stays paused (SRC-47)", async () => {
    await withCourse();
    await deviceDb().sources.update("c", { pausedUntil: PAUSED_INDEFINITELY });
    const at = new Date(Date.now() - 60_000);
    // Finished before an update changed it, so it is an updated lesson (CRS-12).
    await deviceDb().studyEvents.add(
      recordStudy({
        ...{ skillId: "c/one/study", revision: "sha256:old", studiedAt: at, utcOffset: 60 },
      }),
    );
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: /How notablia works/ }));
    const course = await screen.findByRole("dialog", { name: "How notablia works" });
    await within(course).findByText(messages.lessons.progress(1, 2));
    fireEvent.click(await screen.findByRole("button", { name: messages.startOver.action }));
    const question = await screen.findByRole("alertdialog");
    fireEvent.click(within(question).getByRole("button", { name: messages.startOver.action }));
    await within(course).findByText(messages.lessons.progress(0, 2));
    within(course).getByRole("button", { name: messages.source.resume });
    expect(
      within(course).getByRole("button", { name: messages.lessons.start }).hasAttribute("disabled"),
    ).toBe(true);
  });

  it("what a start over said goes when another action starts, and gives way to newer news (SRC-48)", async () => {
    await withCourse();
    await deviceDb().studyEvents.add(
      recordStudy({
        ...{ skillId: "c/one/study", revision: "sha256:one" },
        ...{ studiedAt: new Date(Date.now() - 60_000), utcOffset: 60 },
      }),
    );
    renderApp();
    const library = await screen.findByRole("region", { name: messages.home.sections.library });
    fireEvent.click(within(library).getByRole("button", { name: /How notablia works/ }));
    const startOver = async () => {
      fireEvent.click(await screen.findByRole("button", { name: messages.startOver.action }));
      const question = await screen.findByRole("alertdialog");
      fireEvent.click(within(question).getByRole("button", { name: messages.startOver.action }));
    };
    const pause = async () => {
      fireEvent.click(button(messages.source.pause));
      const lengths = await screen.findByRole("alertdialog");
      fireEvent.click(
        within(lengths).getByRole("button", { name: messages.source.pauseDialog.week }),
      );
    };
    // A start over that fails, then a pause that fails: only the newer one shows.
    const { bulkDelete } = deviceDb().cards;
    const failing = vi.spyOn(deviceDb().cards, "bulkDelete").mockRejectedValueOnce(new Error());
    await startOver();
    await screen.findByText(messages.session.markUnsaved);
    failing.mockImplementation(bulkDelete);
    vi.mocked(setPause).mockRejectedValueOnce(new Error("offline"));
    await pause();
    await screen.findByText(messages.source.failed);
    expect(screen.queryByText(messages.session.markUnsaved)).toBeNull();
    // Starting over drops the older failure, and a pause drops what it said.
    await startOver();
    await screen.findByText(messages.startOver.source.done("How notablia works"));
    expect(screen.queryByText(messages.source.failed)).toBeNull();
    await pause();
    await waitFor(() =>
      expect(screen.queryByText(messages.startOver.source.done("How notablia works"))).toBeNull(),
    );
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
    fireEvent.click(
      await screen.findByRole("button", { name: new RegExp(`^${messages.session.ratings[2]}`) }),
    );
    await screen.findByText(messages.lesson.unsaved);
    expect(screen.getByRole("heading", { name: "Spacing effect" })).toBeDefined();
    // Nothing of the lesson is kept, not even half of it (CRS-5).
    expect(await deviceDb().reviews.count()).toBe(0);
    expect(await deviceDb().cards.count()).toBe(0);
    await focused(
      await screen.findByRole("button", { name: new RegExp(`^${messages.session.ratings[3]}`) }),
    );

    // Missed this time: it comes once more (CRS-8), and nothing has failed since.
    fireEvent.click(
      screen.getByRole("button", { name: new RegExp(`^${messages.session.ratings[1]}`) }),
    );
    fireEvent.click(await screen.findByRole("button", { name: messages.session.showAnswer }));
    expect(screen.queryByText(messages.lesson.unsaved)).toBeNull();
    fireEvent.click(
      await screen.findByRole("button", { name: new RegExp(`^${messages.session.ratings[3]}`) }),
    );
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
    fireEvent.click(
      await screen.findByRole("button", { name: new RegExp(`^${messages.session.ratings[3]}`) }),
    );
    fireEvent.click(await screen.findByRole("button", { name: messages.lesson.nextLesson }));
    await screen.findByText(messages.lesson.which(2, 2));
    expect(screen.getByRole("heading", { name: "Rating" })).toBeDefined();
  });

  it("starts the course from Today, and Done returns there (CRS-14)", async () => {
    await withCourse();
    renderApp();
    expect(await screen.findByText(messages.home.nextLesson(1, 2))).toBeDefined();
    fireEvent.click(button(messages.lessons.start));
    fireEvent.click(await screen.findByRole("button", { name: messages.lesson.continue }));
    fireEvent.click(await screen.findByRole("button", { name: messages.session.showAnswer }));
    fireEvent.click(
      await screen.findByRole("button", { name: new RegExp(`^${messages.session.ratings[3]}`) }),
    );
    fireEvent.click(await screen.findByRole("button", { name: messages.lesson.done }));
    // The next lesson, and Continue now that one is finished.
    await screen.findByText(messages.home.nextLesson(2, 2));
    expect(button(messages.lessons.continue)).toBeDefined();
  });

  it("finds lessons in Search, and opens the next one (SEARCH-4, SEARCH-11, SEARCH-13)", async () => {
    await withCourse();
    renderApp();
    await openSearch();
    fireEvent.click(await screen.findByRole("radio", { name: messages.search.filters.study }));
    fireEvent.click(await screen.findByRole("radio", { name: /^Ratings/ }));
    expect(
      await screen.findByText(messages.search.status.lesson(2, 2, messages.lessons.states.locked)),
    ).toBeDefined();
    expect(screen.queryByRole("button", { name: messages.search.openLesson })).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: /^Spacing/ }));
    expect(
      await screen.findByText(messages.search.status.lesson(1, 2, messages.lessons.states.next)),
    ).toBeDefined();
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
    const course = await screen.findByRole("dialog", { name: "How notablia works" });
    await within(course).findByText(messages.lessons.progress(0, 2));
    expect(await deviceDb().studyEvents.count()).toBe(0);
  });
});
