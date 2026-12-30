import {
  createScheduler,
  RATINGS,
  rateAndRecord,
  recordFeedback,
  wayToPractise,
} from "@notablia/scheduler";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deviceDb, recallSkill, SOURCE_DEFAULTS } from "./lib/db";
import { clearAccountData, recordReview } from "./lib/device-data";
import { deleteFiles, storeFiles } from "./lib/media-files";
import { changeSetting } from "./lib/settings";
import { eventsApi, markLoaded } from "./lib/sync";
import { messages } from "./messages/en";
import { SignedInApp } from "./signed-in-app";

const m = messages.session;

// Lets a test make reading the device's data fail.
const failing = vi.hoisted(() => ({
  open: false,
  start: false,
  holdRating: null as Promise<void> | null,
}));
vi.mock("./lib/session", async (original) => {
  const actual = await original<typeof import("./lib/session")>();
  return {
    ...actual,
    openSession: (...args: Parameters<typeof actual.openSession>) =>
      failing.open ? Promise.reject(new Error("unreadable")) : actual.openSession(...args),
    rateShown: async (...args: Parameters<typeof actual.rateShown>) => {
      if (failing.holdRating) await failing.holdRating;
      return actual.rateShown(...args);
    },
  };
});
vi.mock("./lib/start", async (original) => {
  const actual = await original<typeof import("./lib/start")>();
  return {
    ...actual,
    // Only the session's call, which passes its time zone; Today's own data still reads.
    readStart: (...args: Parameters<typeof actual.readStart>) =>
      failing.start && args[2] !== undefined
        ? Promise.reject(new Error("unreadable"))
        : actual.readStart(...args),
  };
});

async function addSource(items: number, feedId = "f1", title = "How notablia works") {
  await deviceDb().sources.put({
    feedId,
    url: `https://example.com/${feedId}.json`,
    versionId: "v1",
    title,
    author: null,
    homepage: null,
    description: null,
    license: null,
    credits: null,
    itemCount: items,
    origin: null,
    addedAt: new Date(),
    ...SOURCE_DEFAULTS,
  });
  await deviceDb().items.bulkPut(
    Array.from({ length: items }, (_, position) => ({
      feedId,
      itemId: `i${position}`,
      position,
      revision: `sha256:${position}`,
      kind: "concept",
      policy: "memorize",
      content: { term: `Term ${position}`, body: `Body **${position}**` },
      url: `https://example.com/${position}`,
    })),
  );
}

function renderApp() {
  render(
    <SignedInApp
      user={{ id: "u1", name: "You", email: "you@gmail.com" }}
      onSignOut={() => {}}
      onInstall={null}
    />,
  );
}

/**
 * Waits until `term` is shown and ready for the keys: Show answer has focus.
 * Focus moves in the same effects that start listening for the keys, so a
 * key pressed earlier could be lost, as it can't for a person.
 */
async function showing(term: string) {
  await screen.findByRole("heading", { level: 1, name: term });
  await focused(screen.getByRole("button", { name: m.showAnswer }));
}

async function learn() {
  fireEvent.click(await screen.findByRole("button", { name: messages.home.startLearning }));
  await showing("Term 0");
}

const key = (name: string) => fireEvent.keyDown(window, { key: name });

/** Goes back through the browser's history, as Back to Today and End session do. */
async function leave(button: HTMLElement) {
  await act(async () => {
    fireEvent.click(button);
    await new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
  });
}

/** Focus moves in an effect just after the new screen appears. */
async function focused(element: Element) {
  await waitFor(() => expect(document.activeElement).toBe(element));
}

/** The text once it is painted: a key counts from then on, for a user as well (DEV-15). */
async function painted(text: string) {
  const found = await screen.findByText(text);
  await act(() => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve))));
  return found;
}

beforeEach(async () => {
  failing.open = false;
  failing.start = false;
  failing.holdRating = null;
  await clearAccountData();
  await markLoaded();
  // The account has no learning events; nothing reaches the network (SYNC-5).
  vi.spyOn(eventsApi, "fetch").mockResolvedValue([]);
  vi.spyOn(eventsApi, "save").mockResolvedValue();
  history.replaceState(null, "");
});

describe("SCH-25, SCH-28, SCH-29: Never ask again", () => {
  const chord = (target: Element | Window = window, repeat = false) =>
    fireEvent.keyDown(target, { key: "Enter", ctrlKey: true, repeat });
  /** The line about the item marked last, which screen readers announce. */
  const expectLine = (term: string) =>
    expect(screen.getAllByRole("status").map((status) => status.textContent)).toContain(
      m.wontBeAsked(term),
    );
  const markButton = () => screen.getByRole("button", { name: m.neverAskAgain });
  /** Half a second passes, in which a new card ignores clicks on Never ask again. */
  function settle() {
    const now = performance.now.bind(performance);
    vi.spyOn(performance, "now").mockImplementation(() => now() + 500);
  }
  afterEach(() => void vi.restoreAllMocks());

  it("ignores links and held keys, undoes a revealed card twice, and doesn't offer Undo on Done", async () => {
    await addSource(2);
    renderApp();
    await learn();
    key(" ");
    const link = screen.getByRole("link", { name: new RegExp(m.openInSource) });
    await focused(screen.getByRole("button", { name: new RegExp(`^${m.ratings[3]}`) }));
    act(() => link.focus());
    expect(chord(link)).toBe(true);
    chord(window, true);
    expect(await deviceDb().markEvents.count()).toBe(0);
    for (let i = 0; i < 2; i++) {
      chord();
      await showing("Term 1");
      const undo = await screen.findByRole("button", { name: m.undo });
      expectLine("Term 0");
      fireEvent.click(undo);
      const good = await screen.findByRole("button", { name: new RegExp(`^${m.ratings[3]}`) });
      await focused(good);
      expect(screen.getByRole("heading", { name: "Term 0" })).toBeDefined();
      expect(screen.queryByRole("button", { name: m.undo })).toBeNull();
    }
    chord();
    await showing("Term 1");
    chord();
    await focused(await screen.findByRole("heading", { name: messages.home.nothingNow }));
    expect(screen.queryByRole("button", { name: m.undo })).toBeNull();
    expect(await deviceDb().reviews.count()).toBe(0);
  });

  it("undoes several marks one after the other, until a card is answered", async () => {
    await addSource(4);
    renderApp();
    await learn();
    chord();
    await showing("Term 1");
    chord();
    await showing("Term 2");
    expectLine("Term 1");
    fireEvent.click(screen.getByRole("button", { name: m.undo }));
    // Nothing was answered since the first mark, so its line is back.
    await showing("Term 1");
    expectLine("Term 0");
    fireEvent.click(screen.getByRole("button", { name: m.undo }));
    await showing("Term 0");
    expect(screen.queryByRole("button", { name: m.undo })).toBeNull();
    const kinds = async () => (await deviceDb().markEvents.toArray()).map(({ kind }) => kind);
    expect((await kinds()).sort()).toEqual(["mark", "mark", "unmark", "unmark"]);

    chord();
    await showing("Term 1");
    key(" ");
    await focused(screen.getByRole("button", { name: new RegExp(`^${m.ratings[3]}`) }));
    expectLine("Term 0");
    key("4");
    await showing("Term 2");
    expect(screen.queryByRole("button", { name: m.undo })).toBeNull();
  });

  it("ignores a click on a card that just came, which was meant for the one before, but not the key", async () => {
    await addSource(4);
    renderApp();
    await learn();
    settle();
    fireEvent.click(markButton());
    await showing("Term 1");
    vi.restoreAllMocks();
    fireEvent.click(markButton());
    expect(markButton().getAttribute("aria-disabled")).toBeNull();
    chord();
    await showing("Term 2");
    expect(await deviceDb().markEvents.count()).toBe(2);
    settle();
    fireEvent.click(markButton());
    await showing("Term 3");
  });

  it("DEV-15: leaves the focus on Never ask again and Undo when they couldn't be stored", async () => {
    await addSource(3);
    renderApp();
    await learn();
    key(" ");
    await focused(screen.getByRole("button", { name: new RegExp(`^${m.ratings[3]}`) }));
    settle();
    const { markEvents } = deviceDb();
    const failOnce = () => vi.spyOn(markEvents, "bulkAdd").mockRejectedValueOnce(full());
    failOnce();
    act(() => markButton().focus());
    fireEvent.click(markButton());
    await painted(m.markUnsaved);
    expect(document.activeElement).toBe(markButton());
    fireEvent.click(markButton());
    await showing("Term 1");

    failOnce();
    const undo = screen.getByRole("button", { name: m.undo });
    act(() => undo.focus());
    fireEvent.click(undo);
    await painted(m.markUnsaved);
    expect(document.activeElement).toBe(undo);
    // With the key, the focus is where the next answer is given.
    act(() => screen.getByRole("button", { name: m.showAnswer }).focus());
    failOnce();
    chord();
    await waitFor(() => expect(markButton().getAttribute("aria-disabled")).toBeNull());
    await focused(screen.getByRole("button", { name: m.showAnswer }));
  });

  it("takes Cmd+Enter on a Mac, and only there", async () => {
    await addSource(3);
    renderApp();
    await learn();
    const command = () => fireEvent.keyDown(window, { key: "Enter", metaKey: true });
    expect(command()).toBe(true);
    expect(markButton().getAttribute("aria-keyshortcuts")).toBe("Control+Enter");
    within(markButton()).getByText(messages.keys.ctrlEnter);

    vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
    chord();
    await showing("Term 1");
    expect(markButton().getAttribute("aria-keyshortcuts")).toBe("Meta+Enter");
    within(markButton()).getByText(messages.keys.cmdEnter);
    expect(command()).toBe(false);
    await showing("Term 2");
    expect(await deviceDb().markEvents.count()).toBe(2);
  });

  it("doesn't mark while the answer is being stored", async () => {
    await addSource(2);
    renderApp();
    await learn();
    key(" ");
    let finish = () => {};
    failing.holdRating = new Promise<void>((resolve) => {
      finish = resolve;
    });
    key("4");
    const mark = screen.getByRole("button", { name: m.neverAskAgain });
    await waitFor(() => expect(mark.getAttribute("aria-disabled")).toBe("true"));
    chord();
    fireEvent.click(mark);
    expect(await deviceDb().markEvents.count()).toBe(0);
    finish();
    await showing("Term 1");
    expect(await deviceDb().markEvents.count()).toBe(0);
  });

  it("DEV-15: keeps the same card and count when the device is full, then retries", async () => {
    await addSource(2);
    renderApp();
    await learn();
    const db = deviceDb();
    vi.spyOn(db.markEvents, "bulkAdd").mockRejectedValueOnce(full());
    chord();
    await painted(m.markUnsaved);
    await showing("Term 0");
    expect(screen.getByText(m.left(2))).toBeDefined();
    expect(await db.markEvents.count()).toBe(0);
    chord();
    await showing("Term 1");
    expect(screen.queryByText(m.markUnsaved)).toBeNull();
    expect(await db.reviews.count()).toBe(0);
  });
});

describe("a session", () => {
  it("shows the term, then the explanation with Open in source, and the ratings with their intervals (SCH-1, SCH-2)", async () => {
    await addSource(2);
    renderApp();
    await learn();
    expect(screen.getByText("How notablia works")).toBeDefined();
    expect(screen.getByText(m.left(2))).toBeDefined();
    expect(screen.queryByText("Body")).toBeNull();
    await focused(screen.getByRole("button", { name: m.showAnswer }));

    key(" ");
    expect(screen.getByText("0", { selector: "strong" })).toBeDefined();
    expect(
      screen.getByRole("link", { name: new RegExp(m.openInSource) }).getAttribute("href"),
    ).toBe("https://example.com/0");
    expect(
      screen.getByRole("button", {
        name: `${m.ratings[1]} ${m.interval({ amount: 1, unit: "min" })}`,
      }),
    ).toBeDefined();
    expect(
      screen.getByRole("button", {
        name: `${m.ratings[2]} ${m.interval({ amount: 6, unit: "min" })}`,
      }),
    ).toBeDefined();
    const good = screen.getByRole("button", {
      name: `${m.ratings[3]} ${m.interval({ amount: 10, unit: "min" })}`,
    });
    await focused(good);
  });

  it("rates with the keys 1 to 4, and a card rated Good comes back in the same session", async () => {
    await addSource(1);
    renderApp();
    await learn();
    key(" ");
    key("3");
    // Good on a new card: back in 10 minutes, shown early when nothing else is left (SCH-11).
    const show = await screen.findByRole("button", { name: m.showAnswer });
    expect(screen.getByRole("heading", { level: 1, name: "Term 0" })).toBeDefined();
    expect(screen.getByText(m.left(1))).toBeDefined();
    expect(await deviceDb().reviews.count()).toBe(1);
    await focused(show);
  });

  it("ends with the done screen: how many cards were rated and when the next review is (SCH-13)", async () => {
    await addSource(2);
    renderApp();
    await learn();
    key(" ");
    key("4");
    await showing("Term 1");
    key(" ");
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${m.ratings[4]}`) }));

    const title = await screen.findByRole("heading", { level: 1, name: messages.done.title });
    await focused(title);
    expect(screen.getByText(messages.done.wentThrough(2))).toBeDefined();
    expect(screen.getByText(/^Next review in \d+ days\.$/)).toBeDefined();

    await leave(screen.getByRole("button", { name: messages.done.backToHome }));
    expect(await screen.findByText(messages.home.done)).toBeDefined();
  });

  it("keeps every rating when ended early (SCH-14)", async () => {
    await addSource(3);
    renderApp();
    await learn();
    key(" ");
    key("4");
    await screen.findByRole("heading", { level: 1, name: "Term 1" });

    await leave(screen.getByRole("button", { name: m.endSession }));
    expect(await deviceDb().reviews.count()).toBe(1);
    expect(await screen.findByText(messages.home.whatTheyAre(0, 2, 0))).toBeDefined();
    expect(await screen.findByText(messages.home.cards(2))).toBeDefined();
  });

  it("ignores the space bar on End session, which ends the session instead", async () => {
    await addSource(1);
    renderApp();
    await learn();
    const end = screen.getByRole("button", { name: m.endSession });
    fireEvent.keyDown(end, { key: " " });
    expect(screen.queryByRole("button", { name: new RegExp(`^${m.ratings[3]}`) })).toBeNull();
  });

  it("ignores a held key, which would otherwise turn the card over and rate it", async () => {
    await addSource(1);
    renderApp();
    await learn();
    fireEvent.keyDown(window, { key: " ", repeat: true });
    expect(screen.queryByRole("button", { name: new RegExp(`^${m.ratings[3]}`) })).toBeNull();
    key(" ");
    fireEvent.keyDown(window, { key: "3", repeat: true });
    expect(await deviceDb().reviews.count()).toBe(0);
  });

  it("says so when the cards can't be read and lets the user go back to the home page", async () => {
    await addSource(1);
    failing.open = true;
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.home.startLearning }));
    expect(await screen.findByText(m.failed)).toBeDefined();
    await leave(screen.getByRole("button", { name: messages.nav.back }));
    expect(screen.getByRole("button", { name: messages.home.startLearning })).toBeDefined();
  });

  it("doesn't show a stored card again when what follows can't be read", async () => {
    await addSource(1);
    renderApp();
    await learn();
    key(" ");
    failing.start = true;
    key("4");
    expect(await screen.findByText(m.failed)).toBeDefined();
    expect(await deviceDb().reviews.count()).toBe(1);
  });
});

it("SCH-23: counts soon learning cards in this source and due cards only in the other sources", async () => {
  const now = new Date(2026, 11, 6, 12);
  vi.useFakeTimers({ toFake: ["Date"], now });
  try {
    await addSource(8);
    await addSource(1, "other", "Other notes");
    await changeSetting("session-size", 5);
    const scheduler = await createScheduler();
    for (const [feedId, index, minutesUntilDue] of [
      ["f1", 6, 5],
      ["f1", 7, 10],
      ["other", 0, -60],
    ] as const) {
      const shownAt = new Date(now.getTime() - (minutesUntilDue < 0 ? 86_400_000 : 60_000));
      const { event, card } = rateAndRecord(scheduler, {
        skillId: recallSkill(feedId, `i${index}`),
        revision: `sha256:${index}`,
        card: undefined,
        rating: minutesUntilDue < 0 ? RATINGS.easy : RATINGS.good,
        shownAt,
        ratedAt: shownAt,
        utcOffset: -shownAt.getTimezoneOffset(),
      });
      await recordReview(event, {
        ...card,
        dueAt: new Date(now.getTime() + minutesUntilDue * 60_000),
      });
    }
    renderApp();
    fireEvent.click(
      await screen.findByRole("button", {
        name: messages.sourceLearning.learnFor("How notablia works"),
      }),
    );
    for (let i = 0; i < 5; i++) {
      await showing(`Term ${i}`);
      key(" ");
      key("4");
    }
    const ready = await screen.findByText("3 more are ready in this source.");
    const other = screen.getByText("1 card is waiting in your other sources.");
    expect(ready.nextElementSibling).toBe(other);
  } finally {
    vi.useRealTimers();
  }
});

/** What the browser says when the device is full, as Dexie passes it on. */
const full = () => new DOMException("", "QuotaExceededError");

describe("DEV-15: an answer the device can't store", () => {
  it("keeps the card, says so, and is given again", async () => {
    await addSource(2);
    renderApp();
    await learn();
    key(" ");
    const good = screen.getByRole("button", { name: new RegExp(`^${m.ratings[3]}`) });
    vi.spyOn(deviceDb().reviews, "add").mockRejectedValueOnce(full());
    fireEvent.click(good);
    const note = await painted(m.unsaved);
    expect(note.getAttribute("role")).toBe("status");
    // The same card, turned over, with nothing counted.
    expect(screen.getByRole("heading", { level: 1, name: "Term 0" })).toBeDefined();
    expect(screen.getByText(m.left(2))).toBeDefined();
    expect(await deviceDb().reviews.count()).toBe(0);
    expect(await deviceDb().cards.count()).toBe(0);
    await focused(screen.getByRole("button", { name: new RegExp(`^${m.ratings[3]}`) }));

    key("4");
    await showing("Term 1");
    expect(screen.queryByText(m.unsaved)).toBeNull();
    expect((await deviceDb().reviews.toArray()).map((event) => event.rating)).toEqual([
      RATINGS.easy,
    ]);
  });

  it("says so each time it fails, also after the browser closed the database", async () => {
    await addSource(1);
    renderApp();
    await learn();
    key(" ");
    for (let i = 0; i < 2; i++) {
      vi.spyOn(deviceDb().reviews, "add").mockRejectedValueOnce(full());
      key("3");
      await waitFor(() => expect(screen.queryByText(m.unsaved)).toBeNull());
      await painted(m.unsaved);
    }
    // A full disk closes the connection; the next answer opens a new one.
    const before = deviceDb();
    before.close();
    before.on.close.fire(new Event("close"));
    expect(deviceDb()).not.toBe(before);
    key("4");
    await screen.findByRole("heading", { level: 1, name: messages.done.title });
    expect(await deviceDb().reviews.count()).toBe(1);
  });
});

describe("quotes in a session", () => {
  it("keeps the quote when its feedback can't be stored (DEV-15)", async () => {
    await addSource(0);
    await deviceDb().items.put({
      feedId: "f1",
      itemId: "q0",
      position: 0,
      revision: "sha256:q0",
      kind: "quote",
      policy: "resurface",
      content: { text: "Everywhere means nowhere.", work: { type: "book", title: "Letters" } },
      url: null,
    });
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.home.startLearning }));
    await focused(await screen.findByRole("button", { name: m.feedback.fine }));
    vi.spyOn(deviceDb().resurfaceEvents, "add").mockRejectedValueOnce(full());
    key("3");
    await painted(m.unsaved);
    expect(screen.getByText("Everywhere means nowhere.")).toBeDefined();
    key("1");
    await screen.findByRole("heading", { level: 1, name: messages.done.title });
    const events = await deviceDb().resurfaceEvents.toArray();
    expect(events.map((event) => event.feedback)).toEqual(["less"]);
  });

  it("shows a quote with Less often, Fine and More often, and keeps the answer given with a key (RES-6)", async () => {
    await addSource(0);
    await deviceDb().items.put({
      feedId: "f1",
      itemId: "q0",
      position: 0,
      revision: "sha256:q0",
      kind: "quote",
      policy: "resurface",
      content: {
        text: "Everywhere means nowhere.",
        work: { type: "book", title: "Moral Letters to Lucilius", author: "Seneca" },
      },
      url: null,
    });
    renderApp();
    expect(await screen.findByText(messages.home.whatTheyAre(0, 0, 1))).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: messages.home.startLearning }));
    await screen.findByRole("heading", { level: 1, name: m.quote });
    expect(screen.getByText("Everywhere means nowhere.")).toBeDefined();
    expect(screen.getByText("Moral Letters to Lucilius")).toBeDefined();
    await focused(screen.getByRole("button", { name: m.feedback.fine }));

    key("3");
    await screen.findByRole("heading", { level: 1, name: messages.done.title });
    const [event] = await deviceDb().resurfaceEvents.toArray();
    expect(event).toMatchObject({ skillId: "f1/q0/resurface", feedback: "more" });
  });
});

describe("a quote that starts with a question (QUO-1 to QUO-8)", () => {
  const q = messages.quote;
  const w = messages.word;
  const WAYS = ["read", "work", "phrase"] as const;
  const text = "Our life is frittered away by detail.";

  /** Opens a quote of Walden that came back once before, the only one left today. */
  async function openQuote(way: (typeof WAYS)[number], revision?: string) {
    const id = Array.from({ length: 50 }, (_, i) => `q${i}`).find(
      (one) => wayToPractise(`f1/${one}/resurface`, 1, WAYS) === way,
    ) as string;
    await addSource(0);
    const quotes = [
      { itemId: id, text, title: "Walden", more: { phrase: "frittered away", note: "Simplify!" } },
      { itemId: "emma", text: "One.", title: "Emma", more: {} },
      { itemId: "ulysses", text: "Two.", title: "Ulysses", more: {} },
    ];
    await deviceDb().items.bulkPut(
      quotes.map(({ itemId, text, title, more }, position) => ({
        feedId: "f1",
        itemId,
        position,
        revision: revision ?? `sha256:${itemId}`,
        kind: "quote",
        policy: "resurface",
        content: { text, work: { type: "book", title }, ...more },
        url: "https://example.org/walden",
      })),
    );
    // Walden came back a month ago, the others yesterday (RES-2).
    const day = 24 * 60 * 60_000;
    await deviceDb().resurfaceEvents.bulkAdd(
      quotes.map(({ itemId }, index) => {
        const at = new Date(Date.now() - (index === 0 ? 30 : 1) * day);
        return {
          ...recordFeedback({
            skillId: `f1/${itemId}/resurface`,
            revision: `sha256:${itemId}`,
            feedback: "fine",
            shownAt: at,
            givenAt: at,
            utcOffset: 60,
          }),
          unsaved: 1 as const,
        };
      }),
    );
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.home.startLearning }));
  }

  /** What was stored for the quote, besides the feedback a month ago. */
  async function finish(choice: string) {
    key(choice);
    await screen.findByRole("heading", { level: 1, name: messages.done.title });
    expect(await deviceDb().reviews.count()).toBe(0);
    return (await deviceDb().resurfaceEvents.toArray()).slice(3).map((event) => event.feedback);
  }

  it("asks for the book without giving it away, then shows everything", async () => {
    await openQuote("work");
    await screen.findByText(q.whichWork.book);
    const works = within(screen.getByRole("group")).getAllByRole("button");
    expect(works.map((button) => button.textContent)).toEqual(["Emma", "Ulysses", "Walden"]);
    await focused(works[0] as HTMLElement);
    expect(screen.queryByText("Simplify!")).toBeNull();
    expect(screen.queryByText(m.openInSource)).toBeNull();
    // The keys of the feedback do nothing yet.
    key("3");
    expect(screen.getByText(q.whichWork.book)).toBeDefined();

    fireEvent.click(works[0] as HTMLElement);
    expect(await screen.findByText(q.youChose("Emma"))).toBeDefined();
    expect(screen.getByText(w.notQuite)).toBeDefined();
    expect(screen.getByText("Walden")).toBeDefined();
    expect(screen.getByText("Simplify!")).toBeDefined();
    const fine = screen.getByRole("button", { name: m.feedback.fine });
    await focused(fine);
    // Screen readers hear how it went, and which book was right.
    const said = (fine.getAttribute("aria-describedby") ?? "")
      .split(" ")
      .map((id) => document.getElementById(id)?.textContent);
    expect(said[0]).toContain(w.notQuite);
    expect(said[1]).toContain("Walden");
    expect(await finish("3")).toEqual(["more"]);
  });

  it("asks for the missing phrase, and marks it afterwards", async () => {
    await openQuote("phrase");
    const field = await screen.findByRole("textbox", { name: q.whatIsMissing });
    await focused(field);
    expect(screen.getByText(/^Our life is/).textContent).toBe(`Our life is ${q.blank} by detail.`);
    expect(screen.getByText("Walden")).toBeDefined();
    expect(screen.queryByText("Simplify!")).toBeNull();
    fireEvent.change(field, { target: { value: "Frittered away" } });
    fireEvent.click(screen.getByRole("button", { name: w.check }));
    expect(await screen.findByText(w.right)).toBeDefined();
    expect(screen.getByText("frittered away").tagName).toBe("MARK");
    await focused(screen.getByRole("button", { name: m.feedback.fine }));
    expect(await finish("1")).toEqual(["less"]);
  });

  it("gives no verdict after I don't know, and none to a quote that comes to read", async () => {
    await openQuote("phrase");
    fireEvent.click(await screen.findByRole("button", { name: w.dontKnow }));
    expect(await screen.findByText("frittered away")).toBeDefined();
    expect(screen.queryByText(w.right)).toBeNull();
    expect(screen.queryByText(w.notQuite)).toBeNull();
    expect(await finish("2")).toEqual(["fine"]);
  });

  it("comes to read again once its text has changed (QUO-1)", async () => {
    await openQuote("phrase", "sha256:changed");
    await focused(await screen.findByRole("button", { name: m.feedback.fine }));
    expect(screen.getByText(text)).toBeDefined();
  });

  it("keeps how it went when the feedback can't be stored (DEV-15)", async () => {
    await openQuote("work");
    fireEvent.click(await screen.findByRole("button", { name: "Walden" }));
    await screen.findByText(w.right);
    vi.spyOn(deviceDb().resurfaceEvents, "add").mockRejectedValueOnce(full());
    key("2");
    await painted(m.unsaved);
    expect(screen.getByText(w.right)).toBeDefined();
    expect(await finish("2")).toEqual(["fine"]);
  });
});

describe("typing a command or a term (EX-5 to EX-8)", () => {
  const w = messages.word;
  const n = messages.note;

  /** An item from notes that was rated once, days ago, and is due. */
  async function openDue(itemId: string, kind: string, content: Record<string, unknown>) {
    await addSource(0);
    await deviceDb().items.put({
      feedId: "f1",
      itemId,
      position: 0,
      revision: "sha256:n",
      kind,
      policy: "memorize",
      content,
      url: null,
    });
    const before = new Date(Date.now() - 3 * 24 * 60 * 60_000);
    const { card, event } = rateAndRecord(await createScheduler(), {
      skillId: recallSkill("f1", itemId),
      revision: "sha256:n",
      card: undefined,
      rating: RATINGS.good,
      shownAt: before,
      ratedAt: before,
      utcOffset: 60,
    });
    await recordReview(event, card);
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.home.startLearning }));
  }
  const openCommand = async () => {
    await openDue("undo", "command", { task: "Undo it", command: "git reset --soft HEAD~1" });
    await screen.findByRole("heading", { level: 1, name: "Undo it" });
    const field = screen.getByRole("textbox", { name: n.typeTheCommand });
    await focused(field);
    return field;
  };
  const type = (field: HTMLElement, value: string) => {
    fireEvent.change(field, { target: { value } });
    fireEvent.submit(field);
  };
  const ratings = async () =>
    (await deviceDb().reviews.orderBy("ratedAt").toArray()).map((event) => event.rating);

  it("SCH-29: Ctrl+Enter in a command field doesn't submit what was typed", async () => {
    const field = await openCommand();
    fireEvent.change(field, { target: { value: "git reset --soft HEAD~1" } });
    expect(fireEvent.keyDown(field, { key: "Enter", ctrlKey: true })).toBe(false);
    await screen.findByRole("heading", { name: messages.home.nothingNow });
    expect(await ratings()).toEqual([RATINGS.good]);
    expect(await deviceDb().markEvents.count()).toBe(1);
  });

  it("rates the right command Good and goes on with Continue", async () => {
    type(await openCommand(), "$ git reset  --soft HEAD~1");
    await focused(await screen.findByRole("button", { name: w.continue }));
    expect(screen.getByText(w.right)).toBeDefined();
    expect(await ratings()).toEqual([RATINGS.good, RATINGS.good]);
    fireEvent.click(screen.getByRole("button", { name: w.continue }));
    await screen.findByRole("heading", { level: 1, name: messages.done.title });
  });

  it("lets the user rate a command that differs, also with the keys", async () => {
    const field = await openCommand();
    // A key that rates other cards is text here.
    key("3");
    type(field, "git reset --soft @~1");
    await focused(await screen.findByRole("button", { name: new RegExp(`^${m.ratings[3]}`) }));
    expect(screen.getByText("git reset --soft @~1")).toBeDefined();
    expect(screen.getByText("git reset --soft HEAD~1")).toBeDefined();
    expect(screen.queryByText(w.right)).toBeNull();
    // Nothing is rated until the user does.
    expect(await ratings()).toEqual([RATINGS.good]);
    key("4");
    await screen.findByRole("heading", { level: 1, name: messages.done.title });
    expect(await ratings()).toEqual([RATINGS.good, RATINGS.easy]);
  });

  it("takes a command without letters", async () => {
    await openDue("again", "command", { task: "Run it again", command: "!!" });
    type(await screen.findByRole("textbox", { name: n.typeTheCommand }), "!!");
    await screen.findByText(w.right);
  });

  it("rates I don't know Again and shows the command", async () => {
    await openCommand();
    fireEvent.click(screen.getByRole("button", { name: w.dontKnow }));
    await focused(await screen.findByRole("button", { name: w.continue }));
    expect(screen.getByText("git reset --soft HEAD~1")).toBeDefined();
    expect(screen.queryByText(w.notQuite)).toBeNull();
    expect(await ratings()).toEqual([RATINGS.good, RATINGS.again]);
  });

  it("asks for a concept with its explanation, without giving its name away", async () => {
    const exercises = ["flip", "type"] as const;
    const id = Array.from({ length: 50 }, (_, i) => `c${i}`).find(
      (itemId) => wayToPractise(recallSkill("f1", itemId), 1, exercises) === "type",
    ) as string;
    await openDue(id, "concept", {
      term: "Reverse proxy",
      body: "A **reverse proxy** or edge server stands before servers.",
      accept: ["Edge server"],
      image: { src: "x", sha256: "a".repeat(64), alt: "A reverse proxy in front of servers" },
    });
    const field = await screen.findByRole("textbox", { name: n.whatIsItCalled });
    expect(document.body.textContent).toContain("A … or … stands before servers.");
    expect(document.body.innerHTML.toLowerCase()).not.toMatch(/reverse proxy|edge server/);
    type(field, "edge-server");
    await screen.findByRole("heading", { level: 1, name: "Reverse proxy" });
    expect(await ratings()).toEqual([RATINGS.good, RATINGS.good]);
  });
});

describe("putting in order and matching (EX-9 to EX-13)", () => {
  const w = messages.word;
  const e = messages.exercise;
  const DAY = 24 * 60 * 60_000;
  const texts = (count: number) => Array.from({ length: count }, (_, i) => `Entry ${i + 1}`);

  /** An ID whose exercise is `exercise` after one rating, among `exercises` (EX-2). */
  const idFor = <E extends string>(exercises: readonly [E, ...E[]], exercise: E) =>
    Array.from({ length: 50 }, (_, i) => `n${i}`).find(
      (id) => wayToPractise(recallSkill("f1", id), 1, exercises) === exercise,
    ) as string;

  async function openDue(itemId: string, kind: string, content: Record<string, unknown>) {
    await addSource(0);
    await deviceDb().items.put({
      feedId: "f1",
      itemId,
      position: 0,
      revision: "sha256:n",
      kind,
      policy: "memorize",
      content,
      url: null,
    });
    const before = new Date(Date.now() - 3 * DAY);
    const { card, event } = rateAndRecord(await createScheduler(), {
      skillId: recallSkill("f1", itemId),
      revision: "sha256:n",
      card: undefined,
      rating: RATINGS.good,
      shownAt: before,
      ratedAt: before,
      utcOffset: 60,
    });
    await recordReview(event, card);
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.home.startLearning }));
  }
  const openList = (count: number) =>
    openDue(idFor(["flip", "order"], "order"), "list", {
      title: "Steps",
      ordered: true,
      entries: texts(count).map((text) => ({ text })),
    });
  const openComparison = () =>
    openDue(idFor(["flip", "match"], "match"), "comparison", {
      title: "Cat or dog?",
      sides: ["Cat", "Dog"],
      statements: [
        { text: "Purrs", side: "Cat" },
        { text: "Barks", side: "Dog" },
        { text: "Climbs trees", side: "Cat" },
        { text: "Fetches", side: "Dog" },
      ],
    });
  const choose = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  const choices = () => within(screen.getByRole("group")).getAllByRole("button");
  const ratings = async () =>
    (await deviceDb().reviews.orderBy("ratedAt").toArray()).map((event) => event.rating);

  it.each([
    ["order", () => openList(4)],
    ["match", openComparison],
    [
      "fill",
      () =>
        openDue(idFor(["flip", "fill"], "fill"), "diagram", {
          title: "TCP",
          type: "sequence",
          boxes: ["Client", "Server"],
          arrows: [
            { from: "Client", to: "Server", text: "SYN" },
            { from: "Server", to: "Client", text: "ACK" },
          ],
        }),
    ],
  ])("SCH-29: Ctrl+Enter marks a card to %s before it is answered", async (_, open) => {
    await open();
    await screen.findByRole("group");
    fireEvent.keyDown(document.activeElement ?? window, { key: "Enter", ctrlKey: true });
    await screen.findByRole("heading", { name: messages.home.nothingNow });
    expect(await ratings()).toEqual([RATINGS.good]);
    expect(await deviceDb().markEvents.count()).toBe(1);
  });

  it("puts a list in order: each entry gets its place, and no mistake is Good", async () => {
    await openList(4);
    await screen.findByText(e.first);
    await focused(choices()[0] as HTMLElement);
    expect(choices().map((button) => button.textContent)).not.toEqual(texts(4));
    for (const [at, text] of texts(4).entries()) {
      choose(text);
      if (at === 3) break;
      expect(screen.getByText(e.placed(text, at + 1))).toBeDefined();
      expect(screen.getByText(e.next)).toBeDefined();
      await focused(choices()[0] as HTMLElement);
    }
    await focused(await screen.findByRole("button", { name: w.continue }));
    expect(screen.getAllByText(e.mistakes(0)).length).toBeGreaterThan(0);
    expect(await ratings()).toEqual([RATINGS.good, RATINGS.good]);
    fireEvent.click(screen.getByRole("button", { name: w.continue }));
    await screen.findByRole("heading", { level: 1, name: messages.done.title });
  });

  it("counts several wrong tries for one place as one mistake, which is Hard", async () => {
    await openList(4);
    await screen.findByText(e.first);
    choose("Entry 3");
    expect(screen.getByText(e.notYet)).toBeDefined();
    choose("Entry 4");
    for (const text of texts(4)) choose(text);
    await screen.findByRole("button", { name: w.continue });
    expect(screen.getAllByText(e.mistakes(1)).length).toBeGreaterThan(0);
    // The place that went wrong is marked, not the entry chosen for it.
    const marked = screen.getByText(e.wrong).closest("li");
    expect(marked?.textContent).toContain("Entry 1");
    expect(await ratings()).toEqual([RATINGS.good, RATINGS.hard]);
  });

  it("ignores the second click of a double one, which would answer the next question", async () => {
    await openComparison();
    await screen.findByText(e.trueFor);
    fireEvent.click(screen.getByRole("button", { name: "Cat" }), { detail: 2 });
    expect(screen.getByText(e.question(1, 4))).toBeDefined();
    expect(screen.queryByRole("button", { name: w.continue })).toBeNull();
  });

  it("tells screen readers which list is asked, with the first question", async () => {
    await openList(12);
    await screen.findByText(e.first);
    const header = document.getElementById(
      screen.getByRole("group").getAttribute("aria-describedby") ?? "",
    );
    expect(header?.textContent).toContain("Steps");
    expect(header?.textContent).toContain(e.places(1, 4, 12));
    choose("Entry 1");
    expect(screen.getByRole("group").getAttribute("aria-describedby")).toBeNull();
  });

  it("asks for a long list in parts, with their places", async () => {
    await openList(12);
    await screen.findByText(e.places(1, 4, 12));
    expect(choices()).toHaveLength(4);
  });

  it("matches statements to sides: a wrong one shows the right side until Continue", async () => {
    await openComparison();
    await screen.findByText(e.trueFor);
    const sides: Record<string, string> = {
      Purrs: "Cat",
      Barks: "Dog",
      "Climbs trees": "Cat",
      Fetches: "Dog",
    };
    const asked = () =>
      Object.keys(sides).find((text) => screen.queryAllByText(text).length > 0) as string;
    for (let at = 0; at < 4; at++) {
      expect(screen.getByText(e.question(at + 1, 4))).toBeDefined();
      const right = sides[asked()] as string;
      if (at === 1 || at === 2) {
        choose(right);
        continue;
      }
      choose(right === "Cat" ? "Dog" : "Cat");
      // The last answer is rated at once, while it still shows what was right (EX-13).
      if (at === 3) await waitFor(async () => expect(await ratings()).toHaveLength(2));
      expect(screen.getAllByText(e.notQuite(right)).length).toBeGreaterThan(0);
      for (const button of choices()) expect(button).toHaveProperty("disabled", true);
      const goOn = screen.getByRole("button", { name: w.continue });
      await focused(goOn);
      // Its answer may still be on its way to the device.
      await waitFor(() => expect(goOn.getAttribute("aria-disabled")).toBeNull());
      fireEvent.click(goOn);
      if (at < 3) await focused(choices()[0] as HTMLElement);
    }
    await focused(await screen.findByRole("button", { name: w.continue }));
    await waitFor(() => expect(screen.getAllByText(e.mistakes(2)).length).toBeGreaterThan(0));
    expect(screen.getAllByText(e.wrong)).toHaveLength(2);
    expect(await ratings()).toEqual([RATINGS.good, RATINGS.again]);
  });

  it("SCH-29: Ctrl+Enter marks a card that waits for Continue after a mistake", async () => {
    await openComparison();
    await screen.findByRole("group");
    // The first dog among the statements goes wrong.
    while (!screen.queryByRole("button", { name: w.continue })) choose("Cat");
    // Enter would go on wherever the focus is; the chord marks.
    fireEvent.keyDown(document.body, { key: "Enter", ctrlKey: true });
    await screen.findByRole("heading", { name: messages.home.nothingNow });
    expect(await deviceDb().markEvents.count()).toBe(1);
  });

  it("fills a diagram's empty places, and says which one is asked (DIA-7 to DIA-12)", async () => {
    const d = messages.diagram;
    const labels = ["SYN", "SYN-ACK", "ACK"];
    await openDue(idFor(["flip", "fill"], "fill"), "diagram", {
      title: "TCP",
      type: "sequence",
      boxes: ["Client", "Server"],
      arrows: [
        { from: "Client", to: "Server", text: "SYN" },
        { from: "Server", to: "Client", text: "SYN-ACK" },
        { from: "Client", to: "Server", text: "ACK" },
      ],
      note: "It opens a connection.",
    });
    await screen.findByText(d.which);
    // The question names the place by its number and its arrow; the label asked for follows from it.
    const asked = () => {
      const question = screen.getByRole("group").getAttribute("aria-labelledby") ?? "";
      const place = Number(
        /place (\d)/.exec(document.getElementById(question)?.textContent ?? "")?.[1],
      );
      expect(document.getElementById(question)?.textContent).toContain(`Arrow ${place}, `);
      return labels[place - 1] as string;
    };
    const names = () => choices().map((button) => button.textContent);
    expect(names()).toEqual(["ACK", "SYN", "SYN-ACK"]);
    expect(screen.queryByText("It opens a connection.")).toBeNull();

    const first = asked();
    choose(first);
    // Its label is placed, and the first one left has the focus (DIA-9).
    expect(names()).toEqual(["ACK", "SYN", "SYN-ACK"].filter((label) => label !== first));
    await focused(choices()[0] as HTMLElement);

    const second = asked();
    const third = names().find((label) => label !== second) as string;
    choose(third);
    expect(screen.getAllByText(e.notQuite(second)).length).toBeGreaterThan(0);
    const goOn = screen.getByRole("button", { name: w.continue });
    await focused(goOn);
    // Enter goes on wherever the focus is (HOME-20), and only to the next place.
    fireEvent.keyDown(document.body, { key: "Enter" });
    expect(names()).toEqual([third]);
    await focused(choices()[0] as HTMLElement);

    choose(third);
    await waitFor(() => expect(screen.getAllByText(e.mistakes(1)).length).toBeGreaterThan(0));
    await focused(await screen.findByRole("button", { name: w.continue }));
    expect(screen.getByText("It opens a connection.")).toBeDefined();
    expect(screen.getByText(new RegExp(`: ${second} \\(Wrong\\)$`))).toBeDefined();
    // One mistake is Hard (EX-12).
    expect(await ratings()).toEqual([RATINGS.good, RATINGS.hard]);
  });

  it("starts over when the answer can't be stored (DEV-15)", async () => {
    await openList(3);
    await screen.findByText(e.first);
    vi.spyOn(deviceDb().reviews, "add").mockRejectedValueOnce(full());
    choose("Entry 2");
    for (const text of texts(3)) choose(text);
    await painted(m.unsaved);
    expect(screen.getByText(e.first)).toBeDefined();
    await focused(choices()[0] as HTMLElement);
    for (const text of texts(3)) choose(text);
    await screen.findByRole("button", { name: w.continue });
    expect(await ratings()).toEqual([RATINGS.good, RATINGS.good]);
  });
});

/** The ways to practise a word from its translation (VOC-6). */
const WAYS = ["flip", "type", "speak"] as const;

describe("typing a word (VOC-9 to VOC-12)", () => {
  const w = messages.word;
  const skill = (id: string) => `f1/${id}/produce`;
  // Words whose second practice is typed (VOC-6).
  const [asked, fault] = Array.from({ length: 50 }, (_, i) => `w${i}`).filter(
    // jsdom can't recognize speech, so speaking is drawn again (VOC-22).
    (id) => wayToPractise(skill(id), 1, WAYS, new Set(["speak"])) === "type",
  ) as [string, string];

  /** "mistake", due and to be typed, and "fault", new, with the same translation. */
  async function openTyping() {
    await addSource(0);
    const item = (itemId: string, position: number, word: string) => ({
      feedId: "f1",
      itemId,
      position,
      revision: "sha256:w",
      kind: "vocab",
      policy: "memorize",
      content: { word, translation: "Fehler", language: "en", translationLanguage: "de" },
      url: null,
    });
    await deviceDb().items.bulkPut([item(asked, 0, "mistake"), item(fault, 1, "fault")]);
    await changeSetting("new-per-day", 0);
    const before = new Date(Date.now() - 3 * 24 * 60 * 60_000);
    const { card, event } = rateAndRecord(await createScheduler(), {
      skillId: skill(asked),
      revision: "sha256:w",
      card: undefined,
      rating: RATINGS.good,
      shownAt: before,
      ratedAt: before,
      utcOffset: 60,
    });
    await recordReview(event, card);
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.home.startLearning }));
    await screen.findByRole("heading", { level: 1, name: "Fehler" });
    const field = screen.getByRole("textbox", { name: messages.word.typeIt("en") });
    await focused(field);
    return field as HTMLInputElement;
  }

  const type = (field: HTMLElement, value: string) => {
    fireEvent.change(field, { target: { value } });
    fireEvent.submit(field);
  };
  const ratings = async () =>
    (await deviceDb().reviews.orderBy("ratedAt").toArray()).map((event) => event.rating);

  it("SCH-29, VOC-32: Ctrl+Enter in a vocabulary field marks both ways without rating", async () => {
    const field = await openTyping();
    fireEvent.change(field, { target: { value: "mistake" } });
    expect(fireEvent.keyDown(field, { key: "Enter", ctrlKey: true })).toBe(false);
    await screen.findByRole("heading", { name: messages.home.nothingNow });
    expect(await ratings()).toEqual([RATINGS.good]);
    expect((await deviceDb().markEvents.toArray()).map(({ skillId }) => skillId).sort()).toEqual([
      `f1/${asked}/produce`,
      `f1/${asked}/understand`,
    ]);
  });

  it("asks for the word and keeps the keyboard from helping", async () => {
    const field = await openTyping();
    expect(
      screen.getByText(w.direction("produce", { language: "en", translationLanguage: "de" })),
    ).toBeDefined();
    expect(field.lang).toBe("en");
    expect(field.getAttribute("autocomplete")).toBe("off");
    expect(field.getAttribute("autocorrect")).toBe("off");
    expect(field.getAttribute("autocapitalize")).toBe("off");
    expect(field.getAttribute("spellcheck")).toBe("false");
    const check = screen.getByRole<HTMLButtonElement>("button", { name: w.check });
    expect(check.disabled).toBe(true);
    // Keys that rate other cards are text here.
    fireEvent.keyDown(field, { key: "3" });
    fireEvent.submit(field);
    expect(await ratings()).toEqual([RATINGS.good]);
    fireEvent.change(field, { target: { value: "m" } });
    expect(check.disabled).toBe(false);
  });

  it("rates a right answer Good, says when it comes back, and goes on with Continue", async () => {
    type(await openTyping(), "Mistake");
    await focused(await screen.findByRole("button", { name: w.continue }));
    expect(screen.getByText(w.right)).toBeDefined();
    expect(screen.getByText("mistake")).toBeDefined();
    expect(screen.getByText(/^Comes back in \d+ (minute|hour|day)s?\.$/)).toBeDefined();
    expect(await ratings()).toEqual([RATINGS.good, RATINGS.good]);
    fireEvent.click(screen.getByRole("button", { name: w.continue }));
    await screen.findByRole("heading", { level: 1, name: messages.done.title });
  });

  it("keeps what was typed when the answer can't be stored, to check it again (DEV-15)", async () => {
    const field = await openTyping();
    vi.spyOn(deviceDb().reviews, "add").mockRejectedValueOnce(full());
    type(field, "Mistake");
    await painted(m.unsaved);
    expect(field.value).toBe("Mistake");
    await focused(field);
    expect(await ratings()).toEqual([RATINGS.good]);
    fireEvent.submit(field);
    expect(await screen.findByText(w.right)).toBeDefined();
    expect(screen.queryByText(m.unsaved)).toBeNull();
    expect(await ratings()).toEqual([RATINGS.good, RATINGS.good]);
  });

  it("rates a wrong answer Again and shows what was typed", async () => {
    type(await openTyping(), "mistakes");
    expect(await screen.findByText(w.notQuite)).toBeDefined();
    expect(screen.getByText(w.youTyped("mistakes"))).toBeDefined();
    expect(await ratings()).toEqual([RATINGS.good, RATINGS.again]);
  });

  it("rates I don't know Again, without a verdict", async () => {
    await openTyping();
    fireEvent.click(screen.getByRole("button", { name: w.dontKnow }));
    expect(await screen.findByText("mistake")).toBeDefined();
    expect(screen.queryByText(w.notQuite)).toBeNull();
    expect(await ratings()).toEqual([RATINGS.good, RATINGS.again]);
  });

  it("rates nothing for another word that fits, and lets the user try again", async () => {
    const field = await openTyping();
    type(field, "fault");
    expect(
      await screen.findByText(
        "fault is right too, but another word is asked here. It starts with m.",
      ),
    ).toBeDefined();
    expect(field.value).toBe("");
    expect(document.activeElement).toBe(field);
    expect(await ratings()).toEqual([RATINGS.good]);
    type(field, "mistake");
    expect(await screen.findByText(w.right)).toBeDefined();
    expect(await ratings()).toEqual([RATINGS.good, RATINGS.good]);
  });

  it("goes on with Enter wherever the focus is, once the answer was checked", async () => {
    type(await openTyping(), "mistake");
    const next = await screen.findByRole("button", { name: w.continue });
    await focused(next);
    // A click on the card, for example to select the word, takes the focus away.
    next.blur();
    fireEvent.keyDown(document.body, { key: "Enter", repeat: true });
    expect(screen.getByRole("button", { name: w.continue })).toBe(next);
    fireEvent.keyDown(document.body, { key: "Enter" });
    await screen.findByRole("heading", { level: 1, name: messages.done.title });
    expect(await ratings()).toEqual([RATINGS.good, RATINGS.good]);
  });

  it("ignores a held Enter key, which would otherwise select Continue", async () => {
    type(await openTyping(), "mistake");
    const next = await screen.findByRole("button", { name: w.continue });
    // True when nothing prevented the key's default action, a click.
    expect(fireEvent.keyDown(next, { key: "Enter", repeat: true })).toBe(false);
    expect(fireEvent.keyDown(next, { key: "Enter" })).toBe(true);
  });
});

describe("saying a word (VOC-21 to VOC-26)", () => {
  const w = messages.word;
  const skill = (id: string) => `f1/${id}/produce`;
  const candidates = Array.from({ length: 200 }, (_, i) => `w${i}`);
  // Words whose second practice is said, and typed or turned over without speech (VOC-6).
  const said = (without: string) =>
    candidates.find(
      (id) =>
        wayToPractise(skill(id), 1, WAYS) === "speak" &&
        wayToPractise(skill(id), 1, WAYS, new Set(["speak"])) === without,
    ) as string;
  const [asked, turnedOver] = [said("type"), said("flip")];
  const HOUR = 60 * 60_000;

  /** The browser's recognition, whose events the test sends. */
  class FakeRecognition extends EventTarget {
    static all: FakeRecognition[] = [];
    lang = "";
    maxAlternatives = 1;
    start = vi.fn();
    stop = vi.fn(() => this.end());
    abort = vi.fn();
    constructor() {
      super();
      FakeRecognition.all.push(this);
    }
    send(type: string, detail: object = {}) {
      act(() => void this.dispatchEvent(Object.assign(new Event(type), detail)));
    }
    end = () => this.send("end");
    hear(...transcripts: string[]) {
      this.send("start");
      this.send("result", { results: [transcripts.map((transcript) => ({ transcript }))] });
      this.end();
    }
    fail(error: string) {
      this.send("error", { error });
      this.end();
    }
  }
  /** Time passes until the card no longer ignores taps meant for Stop. */
  let passed = 0;
  const settle = () => {
    passed += 500;
  };
  const latest = () => FakeRecognition.all.at(-1) as FakeRecognition;
  const microphone = { state: "granted" };

  beforeEach(() => {
    FakeRecognition.all = [];
    microphone.state = "granted";
    passed = 0;
    const now = performance.now.bind(performance);
    vi.spyOn(performance, "now").mockImplementation(() => now() + passed);
    vi.stubGlobal("webkitSpeechRecognition", FakeRecognition);
    vi.stubGlobal("navigator", {
      onLine: true,
      userAgent: navigator.userAgent,
      language: "en",
      permissions: { query: async () => microphone },
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  /** "mistake", due and to be said, and "fault", new, with the same translation. */
  async function addWord(id = asked) {
    await addSource(0);
    const item = (itemId: string, position: number, word: string) => ({
      feedId: "f1",
      itemId,
      position,
      revision: "sha256:w",
      kind: "vocab",
      policy: "memorize",
      content: { word, translation: "Fehler", language: "en", translationLanguage: "de" },
      url: null,
    });
    await deviceDb().items.bulkPut([item(id, 0, "mistake"), item("other", 1, "fault")]);
    await changeSetting("new-per-day", 0);
    const before = new Date(Date.now() - 3 * 24 * HOUR);
    const { card, event } = rateAndRecord(await createScheduler(), {
      skillId: skill(id),
      revision: "sha256:w",
      card: undefined,
      rating: RATINGS.good,
      shownAt: before,
      ratedAt: before,
      utcOffset: 60,
    });
    await recordReview(event, card);
  }
  async function open() {
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.home.startLearning }));
    await screen.findByRole("heading", { level: 1, name: "Fehler" });
  }
  const speakButton = () => screen.findByRole("button", { name: w.speak });
  /** Selects Speak once it has the focus, as each state's main action. */
  async function speak() {
    const button = await speakButton();
    await focused(button);
    settle();
    fireEvent.click(button);
    await focused(screen.getByRole("button", { name: w.stop }));
    expect(screen.getByText(w.listening)).toBeTruthy();
    return latest();
  }
  const ratings = async () =>
    (await deviceDb().reviews.orderBy("ratedAt").toArray()).map((event) => event.rating);

  it("SCH-29: Ctrl+Enter marks a word while it is being listened to", async () => {
    await addWord();
    await open();
    await speak();
    fireEvent.keyDown(document.activeElement ?? window, { key: "Enter", ctrlKey: true });
    await screen.findByRole("heading", { name: messages.home.nothingNow });
    expect(await ratings()).toEqual([RATINGS.good]);
    expect(await deviceDb().markEvents.count()).toBe(2);
  });

  it("rates a right answer Good, whichever alternative it is, and says who listens only until then (VOC-21, VOC-23)", async () => {
    await addWord();
    await open();
    expect(await screen.findByText(w.whoListens)).toBeTruthy();
    expect(screen.getByText(messages.word.sayIt("en"))).toBeTruthy();
    expect(screen.queryByText("mistake")).toBeNull();

    const recognition = await speak();
    expect(recognition).toMatchObject({ lang: "en-US", maxAlternatives: 5 });
    recognition.hear("miss steak", "Mistake");
    await focused(await screen.findByRole("button", { name: w.continue }));
    expect(screen.getByText(w.right)).toBeTruthy();
    expect(screen.getByText("mistake")).toBeTruthy();
    expect(await ratings()).toEqual([RATINGS.good, RATINGS.good]);
    await waitFor(async () => expect(await deviceDb().seenHints.count()).toBe(1));

    // As after a typed answer, Enter goes on wherever the focus is.
    settle();
    (document.activeElement as HTMLElement).blur();
    key("Enter");
    await screen.findByRole("heading", { level: 1, name: messages.done.title });
  });

  it("is said again when the answer can't be stored (DEV-15)", async () => {
    await addWord();
    await open();
    const first = await speak();
    vi.spyOn(deviceDb().reviews, "add").mockRejectedValueOnce(full());
    first.hear("mistake");
    await painted(m.unsaved);
    expect(screen.queryByText("mistake")).toBeNull();
    expect(await ratings()).toEqual([RATINGS.good]);

    // What happens next takes the note's place.
    const second = await speak();
    expect(screen.queryByText(m.unsaved)).toBeNull();
    second.end();
    await screen.findByText(w.heardNothing);
    expect(screen.queryByText(m.unsaved)).toBeNull();
    (await speak()).hear("mistake");
    expect(await screen.findByText(w.right)).toBeTruthy();
    expect(await ratings()).toEqual([RATINGS.good, RATINGS.good]);
  });

  it("lets the user try once more, and then rate, when something else is heard (VOC-24, VOC-25)", async () => {
    await addWord();
    await open();
    (await speak()).hear("Miss steak.");
    expect(await screen.findByText(messages.word.heardOnce("Miss steak"))).toBeTruthy();
    // Silence between the tries doesn't count.
    (await speak()).fail("no-speech");
    expect(await screen.findByText(w.heardNothing)).toBeTruthy();
    expect(await ratings()).toHaveLength(1);

    (await speak()).hear("mystic");
    const good = await screen.findByRole("button", { name: new RegExp(`^${m.ratings[3]}`) });
    await focused(good);
    expect(screen.getByText(messages.word.heard("mystic"))).toBeTruthy();
    expect(screen.getByText("mistake")).toBeTruthy();
    // A tap meant for Stop, and an impatient key, don't rate the word (VOC-21).
    fireEvent.click(good);
    key("4");
    expect(good).toHaveProperty("disabled", false);
    expect(await ratings()).toHaveLength(1);
    settle();
    key("4");
    await screen.findByRole("heading", { level: 1, name: messages.done.title });
    expect(await ratings()).toEqual([RATINGS.good, RATINGS.easy]);
  });

  it("rates nothing for another word that fits, which isn't a try (VOC-12, VOC-23)", async () => {
    await addWord();
    await open();
    (await speak()).hear("fault");
    expect(await screen.findByText(/^fault is right too/)).toBeTruthy();
    (await speak()).hear("mystic");
    expect(await screen.findByText(w.heardOnce("mystic"))).toBeTruthy();
    expect(await ratings()).toHaveLength(1);
  });

  it("rates I don't know Again, without a verdict (VOC-24)", async () => {
    await addWord();
    await open();
    fireEvent.click(await screen.findByRole("button", { name: w.dontKnow }));
    await focused(await screen.findByRole("button", { name: w.continue }));
    expect(screen.queryByText(w.notQuite)).toBeNull();
    expect(await ratings()).toEqual([RATINGS.good, RATINGS.again]);
  });

  it("hears nothing after 8 seconds of nothing, but waits while the browser asks for the microphone (VOC-25)", async () => {
    await addWord();
    microphone.state = "prompt";
    await open();
    const button = await speakButton();
    await focused(button);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fireEvent.click(button);
    act(() => void vi.advanceTimersByTime(60_000));
    expect(screen.getByText(w.listening)).toBeTruthy();
    latest().send("start");
    act(() => void vi.advanceTimersByTime(7000));
    latest().send("speechstart");
    act(() => void vi.advanceTimersByTime(7999));
    expect(screen.getByText(w.listening)).toBeTruthy();
    act(() => void vi.advanceTimersByTime(1));
    expect(screen.getByText(w.heardNothing)).toBeTruthy();
    expect(latest().abort).toHaveBeenCalled();
  });

  it("asks another way when the recognition doesn't start although the microphone is allowed (VOC-22)", async () => {
    await addWord();
    await open();
    const button = await speakButton();
    await focused(button);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fireEvent.click(button);
    await act(async () => {});
    act(() => void vi.advanceTimersByTime(7999));
    expect(screen.getByText(w.listening)).toBeTruthy();
    act(() => void vi.advanceTimersByTime(1));
    vi.useRealTimers();
    expect(await screen.findByText(w.speechUnavailable)).toBeTruthy();
    expect(await deviceDb().pausedWays.count()).toBe(1);
  });

  it("stops when the user selects Stop, also before the browser listens, and when they leave", async () => {
    await addWord();
    await open();
    const first = await speak();
    fireEvent.click(screen.getByRole("button", { name: w.stop }));
    expect(first.abort).toHaveBeenCalled();
    expect(await screen.findByText(w.heardNothing)).toBeTruthy();

    const second = await speak();
    second.send("start");
    fireEvent.click(screen.getByRole("button", { name: w.stop }));
    expect(second.stop).toHaveBeenCalled();
    expect(await screen.findByText(w.heardNothing)).toBeTruthy();

    const third = await speak();
    fireEvent.click(screen.getByRole("button", { name: m.endSession }));
    await waitFor(() => expect(third.abort).toHaveBeenCalled());
  });

  it("says so and asks another way when the recognition fails, and doesn't speak for an hour (VOC-22)", async () => {
    await addWord();
    await open();
    (await speak()).fail("not-allowed");
    const field = await screen.findByRole("textbox", { name: messages.word.typeIt("en") });
    await focused(field);
    // The focus lands on another exercise, which says why.
    const note = screen.getByText(w.speechUnavailable);
    expect(field.getAttribute("aria-describedby")?.split(" ")).toContain(note.id);
    fireEvent.click(screen.getByRole("button", { name: w.dontKnow }));
    expect(await ratings()).toHaveLength(1);
    expect((await deviceDb().pausedWays.toArray()).map(({ way }) => way)).toEqual(["speak"]);

    // Opened again, the word comes the same other way, and nothing has failed this time.
    fireEvent.click(screen.getByRole("button", { name: m.endSession }));
    fireEvent.click(await screen.findByRole("button", { name: messages.home.startLearning }));
    await screen.findByRole("textbox", { name: messages.word.typeIt("en") });
    expect(screen.queryByText(w.speechUnavailable)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: m.endSession }));
    await deviceDb().pausedWays.put({ way: "speak", since: new Date(Date.now() - HOUR) });
    fireEvent.click(await screen.findByRole("button", { name: messages.home.startLearning }));
    await speakButton();
  });

  it("asks another way after Can't speak now, without a note (VOC-19, VOC-22)", async () => {
    await addWord(turnedOver);
    await open();
    fireEvent.click(await screen.findByRole("button", { name: w.cantSpeak }));
    await focused(await screen.findByRole("button", { name: m.showAnswer }));
    expect(screen.queryByText(w.speechUnavailable)).toBeNull();
    expect(await deviceDb().pausedWays.count()).toBe(1);
  });

  it("says so on a flip card too, until it is turned over", async () => {
    await addWord(turnedOver);
    await open();
    (await speak()).fail("network");
    const show = await screen.findByRole("button", { name: m.showAnswer });
    const note = screen.getByText(w.speechUnavailable);
    expect(show.getAttribute("aria-describedby")?.split(" ")).toContain(note.id);
    settle();
    fireEvent.click(show);
    expect(screen.queryByText(w.speechUnavailable)).toBeNull();
  });

  it.each([
    ["offline", () => vi.stubGlobal("navigator", { ...navigator, onLine: false })],
    ["with a refused microphone", () => Object.assign(microphone, { state: "denied" })],
    [
      "in a browser without speech recognition",
      () => vi.stubGlobal("webkitSpeechRecognition", undefined),
    ],
  ])("never asks to speak %s (VOC-22)", async (_, change) => {
    change();
    await addWord();
    await open();
    await screen.findByRole("textbox", { name: messages.word.typeIt("en") });
    expect(screen.queryByRole("button", { name: w.speak })).toBeNull();
  });
});

describe("Keep going (SCH-13, SCH-18)", () => {
  it("ends a session at its size with how many more are waiting, and starts another one", async () => {
    await changeSetting("session-size", 5);
    await addSource(8);
    renderApp();
    await learn();
    for (let i = 0; i < 5; i++) {
      await showing(`Term ${i}`);
      key(" ");
      key("4");
    }
    const title = await screen.findByRole("heading", { level: 1, name: messages.done.sessionDone });
    await focused(title);
    expect(screen.getByText(messages.done.wentThrough(5))).toBeDefined();
    expect(screen.getByText(messages.done.waiting(3))).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: messages.done.keepGoing }));
    await screen.findByRole("heading", { level: 1, name: "Term 5" });
    expect(screen.getByText(m.left(3))).toBeDefined();
  });
});

describe("listening to a word (VOC-18, VOC-19)", () => {
  const w = messages.word;
  const skill = (id: string) => `f1/${id}/understand`;
  const sound = (id: string) => id.padStart(64, "0").replaceAll("w", "a");
  // Words whose second practice is listening (VOC-6).
  const [one, two] = Array.from({ length: 50 }, (_, i) => `w${i}`).filter(
    (id) => wayToPractise(skill(id), 1, ["flip", "listen"]) === "listen",
  ) as [string, string];
  const HOUR = 60 * 60_000;

  /** "thorough" and "advice", due and to be heard, with their sounds on the device. */
  async function addWords() {
    await addSource(0);
    // Only an uploaded source has its sounds on notablia (UP-6).
    await deviceDb().sources.update("f1", { url: null, origin: "repository" });
    const words = [
      { id: one, word: "thorough", translation: "gründlich" },
      { id: two, word: "advice", translation: "Rat" },
    ];
    await changeSetting("new-per-day", 0);
    for (const [position, { id, ...pair }] of words.entries()) {
      await deviceDb().items.put({
        feedId: "f1",
        itemId: id,
        position,
        revision: "sha256:w",
        kind: "vocab",
        policy: "memorize",
        content: {
          ...pair,
          language: "en",
          translationLanguage: "de",
          sound: { src: `media/${sound(id)}`, sha256: sound(id) },
        },
        url: null,
      });
      await storeFiles([{ sha256: sound(id), type: `audio/${id}`, bytes: new ArrayBuffer(1) }]);
      await deviceDb().media.put({ sha256: sound(id) });
      const before = new Date(Date.now() - 3 * 24 * HOUR + position * 1000);
      const { card, event } = rateAndRecord(await createScheduler(), {
        skillId: skill(id),
        revision: "sha256:w",
        card: undefined,
        rating: RATINGS.good,
        shownAt: before,
        ratedAt: before,
        utcOffset: 60,
      });
      await recordReview(event, card);
    }
  }

  async function open() {
    renderApp();
    fireEvent.click(await screen.findByRole("button", { name: messages.home.startLearning }));
    const show = await screen.findByRole("button", { name: m.showAnswer });
    await focused(show);
    return show;
  }
  const listening = () => screen.queryByRole("heading", { level: 1, name: w.listen }) !== null;

  /** The words played, in order; jsdom plays nothing itself. */
  let played: string[] = [];
  beforeEach(() => {
    played = [];
    class SilentAudio extends EventTarget {
      src: string;
      constructor(src: string) {
        super();
        this.src = src;
      }
      play = async () => void played.push(this.src);
      pause() {}
    }
    vi.stubGlobal("Audio", SilentAudio);
    Object.assign(URL, {
      createObjectURL: (blob: Blob) => blob.type.replace("audio/", ""),
      revokeObjectURL: () => {},
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("plays the word once and never shows it before the answer, not to screen readers either", async () => {
    await addWords();
    const show = await open();
    expect(listening()).toBe(true);
    expect(
      screen.getByText(w.direction("understand", { language: "en", translationLanguage: "de" })),
    ).toBeDefined();
    await waitFor(() => expect(played).toEqual([one]));
    expect(document.body.innerHTML).not.toContain("thorough");

    fireEvent.click(screen.getByRole("button", { name: w.play }));
    await waitFor(() => expect(played).toEqual([one, one]));
    fireEvent.click(show);
    expect(screen.getByRole("heading", { level: 1, name: "thorough" })).toBeDefined();
    expect(screen.getByText("gründlich")).toBeDefined();
    expect(screen.queryByRole("button", { name: w.cantListen })).toBeNull();
    await focused(screen.getByRole("button", { name: new RegExp(`^${m.ratings[3]}`) }));
    // Turning it over plays nothing; the next word plays by itself.
    expect(played).toHaveLength(2);
    key("4");
    await waitFor(() => expect(played).toEqual([one, one, two]));
  });

  it("shows the word after Can't listen now, and no listening for an hour, also in a new session", async () => {
    await addWords();
    await open();
    await waitFor(() => expect(played).toEqual([one]));
    fireEvent.click(screen.getByRole("button", { name: w.cantListen }));
    // A key pressed meanwhile doesn't show the answer, which would then be hidden again.
    key(" ");
    expect(screen.queryByText("gründlich")).toBeNull();
    await screen.findByRole("heading", { level: 1, name: "thorough" });
    await focused(screen.getByRole("button", { name: m.showAnswer }));
    expect(screen.queryByRole("button", { name: w.cantListen })).toBeNull();
    expect(played).toEqual([one]);
    // Nothing was rated.
    expect(await deviceDb().reviews.count()).toBe(2);

    key(" ");
    key("4");
    await screen.findByRole("heading", { level: 1, name: "advice" });
    await leave(screen.getByRole("button", { name: m.endSession }));
    fireEvent.click(await screen.findByRole("button", { name: messages.home.startLearning }));
    await screen.findByRole("heading", { level: 1, name: "advice" });
    await leave(screen.getByRole("button", { name: m.endSession }));

    await deviceDb().pausedWays.put({ way: "listen", since: new Date(Date.now() - HOUR) });
    fireEvent.click(await screen.findByRole("button", { name: messages.home.startLearning }));
    await waitFor(() => expect(listening()).toBe(true));
    await waitFor(() => expect(played).toEqual([one, two]));
  });

  it("shows a word whose sound isn't on the device yet (MEDIA-10)", async () => {
    await addWords();
    // One the app never got, one the browser lost: neither can be heard.
    await deleteFiles([sound(one), sound(two)]);
    await deviceDb().media.delete(sound(one));
    await open();
    expect(screen.getByRole("heading", { level: 1, name: "thorough" })).toBeDefined();
    expect(played).toEqual([]);
  });
});
