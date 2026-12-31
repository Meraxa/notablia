// Browsing a source in its panel: what is read, where the focus goes, the search
// history and live changes (docs/architecture/sources.md, SRC-28 to SRC-39).
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SEARCH_RESULT_STATUS } from "./components/search-result";
import { matchText } from "./components/source-items-card";
import { skillsOf } from "./kinds";
import { deviceDb, type ItemRow } from "./lib/db";
import { clearAccountData, recordMarks } from "./lib/device-data";
import { readHistory } from "./lib/search";
import { browseRows } from "./lib/source-items";
import { ALL_BROWSE_KINDS, BROWSE_FIXTURE, rated, wordRow } from "./lib/source-items.sample";
import { eventsApi, markLoaded, syncEventsNow } from "./lib/sync";
import { messages } from "./messages/en";
import { openPanel, words } from "./source-in-panel.sample";

const { feedId, title } = BROWSE_FIXTURE;
const m = messages.sourceItems;

beforeEach(async () => {
  await clearAccountData();
  await markLoaded();
  vi.spyOn(eventsApi, "fetch").mockResolvedValue([]);
  vi.spyOn(eventsApi, "save").mockResolvedValue();
  history.replaceState(null, "");
});
afterEach(() => {
  // jsdom draws its next frame with a timer: one left behind would stop all later frames.
  if (vi.isFakeTimers()) {
    cleanup();
    vi.runAllTimers();
  }
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const rows = () => [...document.querySelectorAll<HTMLElement>("button[id^=source-item-]")];
const row = (itemId: string) => document.getElementById(`source-item-${itemId}`) as HTMLElement;
const filter = () => screen.getByRole<HTMLInputElement>("textbox", { name: m.filter });
const items = () => screen.findByRole("heading", { name: m.title });
const heading = (name: string) => screen.findByRole("heading", { name });
const place = (number: number, total: number) => screen.findByText(m.position(number, total));
const choose = (state: keyof typeof m.states, count: number) =>
  fireEvent.click(screen.getByRole("radio", { name: m.stateCount(m.states[state], count) }));
const back = () => fireEvent.click(screen.getByRole("button", { name: messages.nav.back }));
/** Back in the list, with its heading focused because the row is gone. */
const listHasFocus = async () => {
  const list = await items();
  await waitFor(() => expect(document.activeElement).toBe(list));
};
const opened = async () => (await readHistory()).map(({ itemId }) => itemId);

function openRow(itemId: string) {
  row(itemId).focus();
  fireEvent.click(row(itemId));
}

describe("the list and what Back restores", () => {
  it("keeps text, state, pages and the row's focus after stepping past the rows, without history entries", async () => {
    await openPanel(words(120));
    await items();
    expect(rows()).toHaveLength(50);
    fireEvent.change(filter(), { target: { value: "wor" } });
    choose("notStarted", 120);
    expect(screen.getByRole("status").textContent).toBe(messages.search.count(119));
    fireEvent.click(screen.getByRole("button", { name: messages.search.showMore }));
    expect(rows()).toHaveLength(100);
    expect(document.activeElement).toBe(row("word-51"));

    openRow("word-99");
    await place(99, 119);
    const entries = history.length;
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole("button", { name: m.next }));
    await place(102, 119);
    await waitFor(() => expect(document.activeElement?.textContent).toBe("word 102"));
    expect(history.length).toBe(entries);

    act(() => history.back());
    await items();
    await waitFor(() => expect(document.activeElement).toBe(row("word-99")));
    expect(rows()).toHaveLength(100);
    expect(filter().value).toBe("wor");
    expect(
      screen
        .getByRole("radio", { name: m.stateCount(m.states.notStarted, 120) })
        .getAttribute("aria-checked"),
    ).toBe("true");
  });

  it("starts at the first 50 again after a new filter, and stops at both ends", async () => {
    await openPanel(words(120));
    await items();
    fireEvent.click(screen.getByRole("button", { name: messages.search.showMore }));
    expect(rows()).toHaveLength(100);
    filter().focus();
    fireEvent.change(filter(), { target: { value: "word" } });
    expect(rows()).toHaveLength(50);
    expect(document.activeElement).toBe(filter());

    fireEvent.change(filter(), { target: { value: "word 11" } });
    expect(rows().map(({ id }) => id)).toEqual(
      ["11", ...Array.from({ length: 10 }, (_, i) => `11${i}`)].map((n) => `source-item-word-${n}`),
    );
    const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
    openRow("word-11");
    await place(1, 11);
    expect(button(m.previous).disabled).toBe(true);
    const seen: string[] = [];
    while (!button(m.next).disabled) {
      fireEvent.click(button(m.next));
      seen.push(document.activeElement?.textContent ?? "");
    }
    expect(seen).toEqual(Array.from({ length: 10 }, (_, i) => `word 11${i}`));
    back();
    await items();
    expect(document.activeElement).toBe(row("word-11"));
  });

  it("reads nothing from the device for a keystroke and records no learning", async () => {
    await openPanel(words(120));
    await items();
    // Whatever opening the panel started has ended.
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
    const transactions = vi.spyOn(IDBDatabase.prototype, "transaction");
    for (const value of ["w", "wo", "word 1"]) {
      fireEvent.change(filter(), { target: { value } });
    }
    choose("known", 0);
    choose("all", 120);
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(transactions).not.toHaveBeenCalled();
    transactions.mockRestore();

    openRow("word-1");
    await place(1, 31);
    const db = deviceDb();
    expect(
      await Promise.all(
        [db.cards, db.reviews, db.resurfaceEvents, db.studyEvents].map((table) => table.count()),
      ),
    ).toEqual([0, 0, 0, 0]);
  });
});

describe("the choice Never asked again (SRC-31)", () => {
  const neverAsked = (count: number) =>
    screen.queryByRole("radio", { name: m.stateCount(m.states.neverAsked, count) });

  it("shows the marked items, which stay a part of Known, and goes with the last one", async () => {
    await openPanel(words(3));
    await items();
    expect(screen.getAllByRole("radio")).toHaveLength(4);
    const word = { skills: skillsOf(wordRow(1)), revision: "word-1" };
    await act(() => recordMarks([word], "mark", new Date()));
    await waitFor(() => expect(neverAsked(1)).not.toBeNull());
    screen.getByRole("radio", { name: m.stateCount(m.states.known, 1) });
    choose("neverAsked", 1);
    expect(rows().map(({ id }) => id)).toEqual(["source-item-word-1"]);

    // It stays as long as it is chosen, so the list doesn't jump.
    await act(() => recordMarks([word], "unmark", new Date()));
    await waitFor(() => expect(rows()).toHaveLength(0));
    expect(neverAsked(0)?.getAttribute("aria-checked")).toBe("true");
    choose("all", 3);
    expect(neverAsked(0)).toBeNull();
  });
});

describe("the count above the rows (SRC-32)", () => {
  const status = () => screen.getByRole("status").textContent;

  it("announces what changes, and helps when nothing matches", async () => {
    await openPanel(words(3));
    await items();
    expect(screen.getByText(messages.search.count(3))).toBeDefined();
    expect(status()).toBe("");
    fireEvent.change(filter(), { target: { value: "word" } });
    expect(status()).toBe(messages.search.count(2));
    fireEvent.change(filter(), { target: { value: "nothing" } });
    expect(status()).toBe(m.none);
    choose("known", 0);
    expect(status()).toBe(m.noneInState);
    // Nothing to search for is an empty field, too.
    for (const value of ["", " – "]) {
      fireEvent.change(filter(), { target: { value } });
      expect(status()).toBe(m.emptyState);
    }
    choose("all", 3);
    expect(status()).toBe(messages.search.count(3));
  });

  it("says under Known how many of the matches are marked", async () => {
    await openPanel(words(5));
    await items();
    const marked = [1, 2].map((i) => ({ skills: skillsOf(wordRow(i)), revision: `word-${i}` }));
    await act(() => recordMarks(marked, "mark", new Date()));
    await screen.findByRole("radio", { name: m.stateCount(m.states.known, 2) });
    choose("known", 2);
    expect(status()).toBe("2 items, all of them never asked again");
    fireEvent.change(filter(), { target: { value: "word 1" } });
    expect(status()).toBe("1 item, never asked again");
    choose("all", 5);
    expect(status()).toBe(messages.search.count(1));

    const { rows: read } = browseRows(words(306), new Map());
    const known = read.map((row, i) => ({ ...row, state: "known" as const, marked: i < 40 }));
    expect(matchText(known, "", "known")).toBe("306 items, 40 of them never asked again");
    expect(matchText(known.slice(40), "", "known")).toBe("266 items");
  });

  it("stays silent when Back returns to the list, until it changes again", async () => {
    await openPanel(words(3));
    await items();
    fireEvent.change(filter(), { target: { value: "word" } });
    expect(status()).toBe(messages.search.count(2));
    openRow("word-1");
    await place(1, 2);
    back();
    await items();
    expect(document.activeElement).toBe(row("word-1"));
    expect(screen.getByText(messages.search.count(2))).toBeDefined();
    expect(status()).toBe("");
    fireEvent.change(filter(), { target: { value: "" } });
    expect(status()).toBe(messages.search.count(3));
  });
});

describe("what can be done with an opened item (SRC-40)", () => {
  const button = (name: string) => screen.queryByRole("button", { name });
  const { neverAskAgain, markUnsaved } = messages.session;
  const { learnAgain, status } = messages.search;
  const startOver = messages.startOver.action;
  /** The status says this, and has the focus. */
  const says = (text: string | RegExp) =>
    waitFor(() => {
      expect(document.activeElement?.id).toBe(SEARCH_RESULT_STATUS);
      expect(document.activeElement?.textContent).toMatch(text);
    });

  it("marks a word in both directions, takes it back, and stays with it when it leaves the list", async () => {
    await openPanel(words(3));
    await items();
    choose("notStarted", 3);
    openRow("word-1");
    await place(2, 3);
    await waitFor(() => expect(button(neverAskAgain)).not.toBeNull());
    // Nothing to start over from yet.
    expect(button(startOver)).toBeNull();

    fireEvent.click(button(neverAskAgain) as HTMLElement);
    await says(status.marked);
    expect((await deviceDb().marked.toArray()).map(({ skillId }) => skillId).sort()).toEqual(
      [...skillsOf(wordRow(1))].sort(),
    );
    expect(button(neverAskAgain)).toBeNull();
    expect(button(startOver)).not.toBeNull();
    await place(2, 3);

    // The second click of a double one changes nothing.
    fireEvent.click(button(learnAgain) as HTMLElement, { detail: 2 });
    expect(await deviceDb().marked.count()).toBe(2);
    fireEvent.click(button(learnAgain) as HTMLElement);
    await says(new RegExp(status.new));
    expect(await deviceDb().marked.count()).toBe(0);
    expect(button(startOver)).toBeNull();
  });

  it("starts over only after the question, which says what is lost", async () => {
    const skills = skillsOf(wordRow(1));
    await deviceDb().cards.bulkPut([await rated(skills[0] ?? "")]);
    await recordMarks([{ skills, revision: "word-1" }], "mark", new Date());
    await openPanel(words(3));
    await items();
    openRow("word-1");
    await place(2, 3);
    fireEvent.click(await screen.findByRole("button", { name: startOver }));
    const question = await screen.findByRole("alertdialog", {
      name: "Start over with “word 1”?",
      description:
        "It's new again. It loses its schedule, and it's no longer marked Never ask again. This can't be undone.",
    });
    const cancel = within(question).getByRole("button", { name: messages.dialog.cancel });
    expect(document.activeElement).toBe(cancel);
    fireEvent.click(cancel);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(await deviceDb().resetEvents.count()).toBe(0);

    fireEvent.click(button(startOver) as HTMLElement);
    const again = await screen.findByRole("alertdialog");
    fireEvent.click(within(again).getByRole("button", { name: startOver }));
    await says(new RegExp(status.new));
    expect(await deviceDb().cards.count()).toBe(0);
    expect(await deviceDb().marked.count()).toBe(0);
    expect(button(startOver)).toBeNull();
    back();
    await items();
    screen.getByRole("radio", { name: m.stateCount(m.states.notStarted, 3) });
  });

  it("says when a change can't be stored, and leaves the item as it was", async () => {
    await openPanel(words(3));
    await items();
    openRow("word-1");
    await place(2, 3);
    vi.spyOn(deviceDb().markEvents, "bulkAdd").mockRejectedValueOnce(new Error("full"));
    fireEvent.click(await screen.findByRole("button", { name: neverAskAgain }));
    await screen.findByText(markUnsaved);
    expect(await deviceDb().marked.count()).toBe(0);
    fireEvent.click(button(neverAskAgain) as HTMLElement);
    await says(status.marked);
    expect(screen.queryByText(markUnsaved)).toBeNull();
  });

  it("offers nothing for a quote or a reference item", async () => {
    await openPanel(ALL_BROWSE_KINDS);
    await items();
    for (const [itemId, number] of [
      ["quote", 2],
      ["list", 5],
    ] as const) {
      openRow(itemId);
      await place(number, 7);
      await waitFor(() =>
        expect(document.getElementById(SEARCH_RESULT_STATUS)?.textContent).not.toBe(""),
      );
      for (const name of [neverAskAgain, learnAgain, startOver]) expect(button(name)).toBeNull();
      back();
      await items();
    }
  });
});

describe("the arrow keys (SRC-39)", () => {
  it("step only from the heading and the step buttons", async () => {
    await openPanel(
      ALL_BROWSE_KINDS.map((item) => ({ ...item, url: "https://example.com/original" })),
    );
    await items();
    openRow("diagram");
    await place(7, 7);
    const press = (element: HTMLElement, key: string) => {
      element.focus();
      fireEvent.keyDown(element, { key });
    };
    const diagram = document.querySelector<HTMLElement>("[data-scrolls-sideways]");
    expect(diagram).not.toBeNull();
    for (const element of [diagram as HTMLElement, screen.getByRole("link")]) {
      press(element, "ArrowLeft");
      expect(screen.getByText(m.position(7, 7))).toBeDefined();
    }
    const last = await heading("A wide exchange");
    fireEvent.keyDown(last, { key: "ArrowLeft", altKey: true });
    fireEvent.keyDown(last, { key: "ArrowUp" });
    fireEvent.keyDown(last, { key: "ArrowRight" });
    expect(screen.getByText(m.position(7, 7))).toBeDefined();
    press(last, "ArrowLeft");
    await place(6, 7);
    press(screen.getByRole("button", { name: m.next }), "ArrowRight");
    await place(7, 7);
  });
});

describe("Recently opened (SRC-38)", () => {
  it("has a row's item at once, and one reached by stepping only after a second", async () => {
    await openPanel(words(5));
    await items();
    openRow("word-1");
    await place(2, 5);
    await vi.waitFor(async () => expect(await opened()).toEqual(["word-1"]));

    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const wait = (ms: number) => act(async () => vi.advanceTimersByTime(ms));
    const step = () => fireEvent.click(screen.getByRole("button", { name: m.next }));
    step();
    await wait(999);
    step();
    await wait(999);
    expect(await opened()).toEqual(["word-1"]);
    await wait(1);
    expect(await opened()).toEqual(["word-3", "word-1"]);
    step();
    await wait(999);
    back();
    await wait(5000);
    expect(await opened()).toEqual(["word-3", "word-1"]);
  });

  it("leaves out an item left by closing the panel", async () => {
    await openPanel(words(5));
    await items();
    openRow("word-1");
    await place(2, 5);
    await vi.waitFor(async () => expect(await opened()).toEqual(["word-1"]));
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fireEvent.click(screen.getByRole("button", { name: m.next }));
    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    await act(async () => vi.advanceTimersByTime(5000));
    expect(await opened()).toEqual(["word-1"]);
  });
});

describe("live changes (SRC-35)", () => {
  const db = deviceDb;
  const update = (itemId: string, change: Partial<ItemRow>) =>
    act(() => db().items.update([feedId, itemId], change));

  it("an update replaces the rows and moves the focus only when its row is gone", async () => {
    await openPanel(words(4));
    await items();
    row("word-2").focus();
    await act(() =>
      db().transaction("rw", db().items, async () => {
        await db().items.delete([feedId, "word-1"]);
        await db().items.update([feedId, "word-3"], { position: -1 });
      }),
    );
    await waitFor(() =>
      expect(rows().map(({ id }) => id)).toEqual([
        "source-item-word-3",
        "source-item-word-0",
        "source-item-word-2",
      ]),
    );
    expect(document.activeElement).toBe(row("word-2"));
    await act(() => db().items.delete([feedId, "word-2"]));
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(document.activeElement).toBe(filter());
  });

  it("without items left, the focus goes to the source's name", async () => {
    await openPanel(words(1));
    await items();
    filter().focus();
    await act(() => db().items.clear());
    await waitFor(() => expect(screen.queryByRole("heading", { name: m.title })).toBeNull());
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1, name: title }));
  });

  it("a pause keeps the filter, the state and the focus", async () => {
    await openPanel(words(4));
    await items();
    fireEvent.change(filter(), { target: { value: "word" } });
    choose("notStarted", 4);
    row("word-2").focus();
    await act(() => db().sources.update(feedId, { pausedUntil: new Date(Date.now() + 1e9) }));
    await screen.findByRole("button", { name: messages.source.resume });
    expect(rows()).toHaveLength(3);
    expect(filter().value).toBe("word");
    expect(document.activeElement).toBe(row("word-2"));
  });

  it("an opened item that leaves the state stays, and stepping goes on from its place", async () => {
    await openPanel(words(4));
    await items();
    choose("notStarted", 4);
    openRow("word-1");
    await place(2, 4);
    await act(async () => {
      await db().cards.put(await rated(`${feedId}/word-1/understand`));
    });
    await screen.findByText(/Next review/);
    await waitFor(() => expect(document.activeElement?.textContent).toBe("word 1"));
    fireEvent.click(screen.getByRole("button", { name: m.next }));
    await place(2, 3);
    await heading("word 2");
    fireEvent.click(screen.getByRole("button", { name: m.previous }));
    await place(1, 3);
    back();
    await items();
    // Its row isn't among the matches any more.
    await listHasFocus();
  });

  it("SCH-30: a mark that comes in by sync changes the opened item, the rows and their numbers", async () => {
    await openPanel(words(4));
    await items();
    choose("notStarted", 4);
    openRow("word-1");
    await place(2, 4);
    const markedAt = new Date().toISOString();
    const marks = ["understand", "produce"].map((direction, i) => ({
      number: i + 1,
      id: `01900000-0000-7000-8000-00000000000${i}`,
      kind: "mark",
      skill_id: `${feedId}/word-1/${direction}`,
      revision: "word-1",
      rating: null,
      feedback: null,
      shown_at: markedAt,
      answered_at: markedAt,
      utc_offset: 60,
    }));
    vi.mocked(eventsApi.fetch).mockResolvedValueOnce(marks);
    await act(() => syncEventsNow());
    await screen.findByText(messages.search.status.marked);
    expect(document.activeElement).toBe(await heading("word 1"));
    screen.getByRole("button", { name: messages.search.learnAgain });
    fireEvent.click(screen.getByRole("button", { name: m.next }));
    await place(2, 3);

    back();
    await listHasFocus();
    expect(rows().map(({ id }) => id)).toEqual(["0", "2", "3"].map((n) => `source-item-word-${n}`));
    choose("known", 1);
    expect(rows().map(({ textContent }) => textContent)).toEqual([
      expect.stringContaining(m.states.neverAsked),
    ]);

    await act(() =>
      recordMarks([{ skills: skillsOf(wordRow(1)), revision: "word-1" }], "unmark", new Date()),
    );
    await waitFor(() => expect(rows()).toHaveLength(0));
    choose("notStarted", 4);
    expect(rows()).toHaveLength(4);
  });

  it("an opened item stays as another kind, and closes once the list can't show it", async () => {
    await openPanel(ALL_BROWSE_KINDS);
    await items();
    openRow("concept");
    await place(3, 7);
    const command = { task: "List files", command: "ls" };
    await update("concept", { kind: "command", content: command, revision: "command" });
    await heading("List files");
    const lesson = { title: "A lesson", steps: [{ type: "text", body: "Hello." }] };
    await update("concept", {
      kind: "lesson",
      policy: "study",
      content: lesson,
      revision: "lesson",
    });
    await listHasFocus();

    openRow("quote");
    await place(2, 6);
    await update("quote", { policy: "someday" });
    await listHasFocus();
    openRow("command");
    await place(2, 5);
    await act(() => db().items.delete([feedId, "command"]));
    await listHasFocus();
  });
});
