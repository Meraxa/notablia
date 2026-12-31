// Selecting several items of a source, and what is done with them
// (docs/architecture/sources.md, SRC-41 to SRC-46).
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { skillsOf } from "./kinds";
import { deviceDb } from "./lib/db";
import { clearAccountData, recordMarks } from "./lib/device-data";
import { readHistory } from "./lib/search";
import { ALL_BROWSE_KINDS, BROWSE_FIXTURE, rated, wordRow } from "./lib/source-items.sample";
import { eventsApi, markLoaded } from "./lib/sync";
import { messages } from "./messages/en";
import { openFromLibrary, openPanel, selectName, words } from "./source-in-panel.sample";

const { feedId } = BROWSE_FIXTURE;
const list = messages.sourceItems;
const m = messages.selectItems;
const { neverAskAgain, undo, markUnsaved } = messages.session;
const { learnAgain } = messages.search;
const startOver = messages.startOver.action;

beforeEach(async () => {
  await clearAccountData();
  await markLoaded();
  vi.spyOn(eventsApi, "fetch").mockResolvedValue([]);
  vi.spyOn(eventsApi, "save").mockResolvedValue();
  history.replaceState(null, "");
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const row = (position: number) =>
  document.getElementById(`select-item-word-${position}`) as HTMLElement;
const rows = () => screen.queryAllByRole("checkbox");
const checked = () =>
  rows()
    .filter((own) => own.getAttribute("aria-checked") === "true")
    .map(({ id }) => id.replace("select-item-word-", ""));
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const click = (name: string | RegExp) => fireEvent.click(button(name));
const filter = () => screen.getByRole<HTMLInputElement>("textbox", { name: list.filter });
const type = (value: string) => fireEvent.change(filter(), { target: { value } });
const choose = (state: keyof typeof list.states, count: number) =>
  fireEvent.click(screen.getByRole("radio", { name: list.stateCount(list.states[state], count) }));
/** What the top line says, which screen readers hear. */
const says = (text: string) =>
  waitFor(() =>
    expect(screen.getAllByRole("status").map(({ textContent }) => textContent)).toContain(text),
  );
const marked = async () =>
  [...new Set((await deviceDb().marked.toArray()).map(({ skillId }) => skillId.split("/")[1]))]
    .map((itemId) => itemId?.replace("word-", ""))
    .sort();
const mark = (...positions: number[]) =>
  recordMarks(
    positions.map((position) => ({
      skills: skillsOf(wordRow(position)),
      revision: `word-${position}`,
    })),
    "mark",
    new Date(),
  );

async function openSelect(items = words(8)) {
  await openPanel(items);
  fireEvent.click(await screen.findByRole("button", { name: selectName(0) }));
  await screen.findByRole("dialog", { name: m.title });
}

describe("the list to select in (SRC-41, SRC-42)", () => {
  it("shows only the items to memorize, with the filter and the state of the list", async () => {
    await openPanel(ALL_BROWSE_KINDS);
    await screen.findByRole("button", { name: selectName(0) });
    choose("notStarted", 3);
    type("thorough");
    click(selectName(0));
    await screen.findByRole("dialog", { name: m.title });
    expect(filter().value).toBe("thorough");
    expect(rows()).toHaveLength(1);
    type("");
    choose("all", 3);
    expect(rows().map(({ textContent }) => textContent)).toEqual([
      expect.stringContaining("thorough"),
      expect.stringContaining("Spaced repetition"),
      expect.stringContaining("Find files"),
    ]);
    // Back returns to the list with the same choice, on its button.
    choose("notStarted", 3);
    click(messages.nav.back);
    await screen.findByRole("heading", { name: list.title });
    expect(document.activeElement).toBe(button(selectName(0)));
    screen.getByRole("radio", { name: list.stateCount(list.states.notStarted, 3), checked: true });
  });

  it("isn't offered for a source with only quotes", async () => {
    await openPanel(ALL_BROWSE_KINDS.filter(({ kind }) => kind === "quote"));
    await screen.findByRole("heading", { name: list.title });
    expect(screen.queryByRole("button", { name: selectName(0) })).toBeNull();
  });

  it("selects rows and ranges, across Show more and a new filter, and opens nothing", async () => {
    await openSelect(words(120));
    fireEvent.click(row(3));
    await says(m.selected(1));
    fireEvent.click(row(6), { shiftKey: true });
    expect(checked()).toEqual(["3", "4", "5", "6"]);
    fireEvent.click(row(4), { shiftKey: true });
    // From 6 back to 4: those three go.
    expect(checked()).toEqual(["3"]);

    fireEvent.click(row(48));
    click(messages.search.showMore);
    expect(rows()).toHaveLength(100);
    expect(document.activeElement).toBe(row(50));
    fireEvent.click(row(52), { shiftKey: true });
    expect(checked()).toEqual(["3", "48", "49", "50", "51", "52"]);

    // The rows between are those that match now.
    type("word 5");
    fireEvent.click(row(58), { shiftKey: true });
    expect(checked()).toEqual(["50", "51", "52", "53", "54", "55", "56", "57", "58"]);
    // 52 isn't shown any more: only the clicked row changes.
    fireEvent.click(row(52));
    type("word 1");
    fireEvent.click(row(12), { shiftKey: true });
    expect(checked()).toEqual(["12"]);
    expect(await readHistory()).toEqual([]);
  });
});

describe("the selection (SRC-43, SRC-44)", () => {
  it("keeps items the filter hides, says so, and survives closing the panel", async () => {
    await openSelect();
    fireEvent.click(row(1));
    type("word 2");
    fireEvent.click(row(2));
    screen.getByText(m.hidden(1));
    await says(m.selected(2));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    await openFromLibrary();
    fireEvent.click(await screen.findByRole("button", { name: selectName(2) }));
    await screen.findByRole("dialog", { name: m.title });
    expect(checked()).toEqual(["1", "2"]);
    button(m.clear).focus();
    click(m.clear);
    expect(checked()).toEqual([]);
    expect(document.activeElement).toBe(filter());
  });

  it("takes every match, also those that aren't shown, and only those", async () => {
    await openSelect(words(120));
    type("word");
    click(m.selectAll(119));
    await says(m.selected(119));
    expect(rows()).toHaveLength(50);
    expect(button(m.selectAll(119)).getAttribute("aria-disabled")).toBe("true");
    type("");
    expect(row(0).getAttribute("aria-checked")).toBe("false");
    click(neverAskAgain);
    await says(m.done.mark(119));
    expect(await marked()).toHaveLength(119);
    expect(await marked()).not.toContain("0");
  });

  it("follows the device: a changed state stays selected, and an item that went drops out", async () => {
    await openSelect();
    choose("notStarted", 8);
    for (const position of [1, 2, 3]) fireEvent.click(row(position));
    await act(() => mark(1));
    await screen.findByText(m.hidden(1));
    await says(m.selected(3));
    await act(() => deviceDb().items.delete([feedId, "word-2"]));
    await says(m.selected(2));
    // The word marked elsewhere stays as it is.
    click(neverAskAgain);
    await says(m.doneWith.mark("word 3"));
    expect(await marked()).toEqual(["1", "3"]);
  });
});

describe("what is done with a selection (SRC-45, SRC-46)", () => {
  it("marks and undoes with the keyboard alone, and keeps the focus in the list", async () => {
    await openSelect();
    choose("notStarted", 8);
    row(1).focus();
    fireEvent.click(row(1));
    row(2).focus();
    fireEvent.click(row(2));
    fireEvent.keyDown(row(2), { key: "Enter", ctrlKey: true });
    await says(m.done.mark(2));
    expect(await marked()).toEqual(["1", "2"]);
    // Both rows leave the list, and the next one has their place.
    await waitFor(() => expect(row(2)).toBeNull());
    expect(document.activeElement).toBe(row(3));
    expect(checked()).toEqual([]);

    click(undo);
    await says(m.selected(2));
    expect(await marked()).toEqual([]);
    await waitFor(() => expect(checked()).toEqual(["1", "2"]));
  });

  it("ignores the second click of a double one, which lands on what took the button's place", async () => {
    await mark(3);
    await openSelect();
    const second = (name: string) => fireEvent.click(button(name), { detail: 2 });
    fireEvent.click(row(1));
    click(neverAskAgain);
    await says(m.doneWith.mark("word 1"));
    second(undo);
    expect(await marked()).toEqual(["1", "3"]);
    click(undo);
    await says(m.selected(1));
    await waitFor(() => button(neverAskAgain));
    second(neverAskAgain);
    expect(await marked()).toEqual(["3"]);
    click(m.clear);
    fireEvent.click(row(3));
    await waitFor(() => button(learnAgain));
    second(learnAgain);
    expect(await marked()).toEqual(["3"]);
  });

  it("undoes only what it changed: a word marked before stays marked", async () => {
    await mark(1);
    await openSelect();
    click(m.selectAll(8));
    click(neverAskAgain);
    await says(m.done.mark(7));
    expect(await marked()).toHaveLength(8);
    click(undo);
    await says(m.selected(8));
    expect(await marked()).toEqual(["1"]);
  });

  it("offers what fits: Learn again once all are marked, and the rest in the menu", async () => {
    await mark(1, 2);
    await openSelect();
    fireEvent.click(row(3));
    // A new word can only be marked.
    expect(screen.queryByRole("button", { name: m.more })).toBeNull();
    fireEvent.click(row(1));
    button(neverAskAgain);
    click(m.more);
    const menu = await screen.findByRole("dialog", { name: m.more });
    within(menu).getByRole("button", { name: startOver });
    fireEvent.click(within(menu).getByRole("button", { name: learnAgain }));
    await says(m.doneWith.unmark("word 1"));
    expect(await marked()).toEqual(["2"]);

    fireEvent.click(row(2));
    await waitFor(() => button(learnAgain));
    expect(screen.queryByRole("button", { name: neverAskAgain })).toBeNull();
    fireEvent.keyDown(row(2), { key: "Enter", ctrlKey: true });
    await says(m.doneWith.unmark("word 2"));
    expect(await marked()).toEqual([]);
  });

  it("starts over with the items that have something to lose, after the question", async () => {
    const db = deviceDb();
    await db.cards.bulkPut([await rated(skillsOf(wordRow(1))[0] ?? "")]);
    await mark(2);
    await openSelect();
    click(m.selectAll(8));
    click(m.more);
    const menu = await screen.findByRole("dialog", { name: m.more });
    fireEvent.click(within(menu).getByRole("button", { name: startOver }));
    const question = await screen.findByRole("alertdialog", {
      name: "Start over with 2 items?",
      description:
        "All 2 are new again. 1 loses its schedule, and 1 is no longer marked Never ask again. This can't be undone.",
    });
    fireEvent.click(within(question).getByRole("button", { name: startOver }));
    await says(m.done.reset(2));
    expect(screen.queryByRole("button", { name: undo })).toBeNull();
    expect(await db.cards.count()).toBe(0);
    expect(await marked()).toEqual([]);
    expect(await db.resetEvents.count()).toBe(4);
    await waitFor(() => expect(document.activeElement).toBe(filter()));
  });

  it("keeps the selection when a change can't be stored, and stores nothing", async () => {
    await openSelect();
    fireEvent.click(row(1));
    fireEvent.click(row(2));
    vi.spyOn(deviceDb().marked, "bulkPut").mockRejectedValueOnce(new Error("full"));
    click(neverAskAgain);
    await screen.findByText(markUnsaved);
    await says(m.selected(2));
    expect(checked()).toEqual(["1", "2"]);
    expect(await deviceDb().markEvents.count()).toBe(0);
    click(neverAskAgain);
    await says(m.done.mark(2));
    expect(screen.queryByText(markUnsaved)).toBeNull();
  });

  it("does nothing else while it stores, also when the panel closes meanwhile", async () => {
    await openSelect();
    fireEvent.click(row(1));
    let stored = () => {};
    const wait = new Promise<void>((resolve) => {
      stored = resolve;
    });
    const db = deviceDb();
    const transaction = db.transaction.bind(db) as (...args: unknown[]) => Promise<unknown>;
    vi.spyOn(db, "transaction").mockImplementationOnce(((...args: unknown[]) =>
      wait.then(() => transaction(...args))) as never);
    click(neverAskAgain);
    await says(m.saving(1));
    fireEvent.click(row(2));
    expect(checked()).toEqual(["1"]);
    click(messages.nav.close);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    stored();
    await waitFor(async () => expect(await marked()).toEqual(["1"]));
    // The action is done, so nothing is selected any more.
    await openFromLibrary();
    await screen.findByRole("button", { name: selectName(0) });
  });
});
