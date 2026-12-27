// One item of each kind from notes over two days in a production build, the
// second one offline (docs/architecture/exercises.md, "How the rules are checked").
import { expect, type Page, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { openAccountMenu, startLearning } from "../home";
import {
  BEHIND,
  DAY,
  giveSource,
  MINUTE,
  removeSource,
  setBehind,
  shiftClock,
  storedRatings,
} from "./days";
import { signInBuild } from "./sign-in";

const m = messages.session;
const w = messages.word;
const n = messages.note;
const e = messages.exercise;
const d = messages.diagram;

// The source's ID decides what is drawn (EX-2). With this one, each item comes
// in its new exercise right after its flip card; the third time, the concept
// is a flip card again, and the others aren't.
const FEED = "f7ea57ed-130e-43b9-8983-595c0a6a0cf4";
const COMMAND = "git reset --soft HEAD~1";
const STEPS = ["Parse", "Plan", "Execute"];
const TRUE_FOR: Readonly<Record<string, string>> = {
  Purrs: "Cat",
  Barks: "Dog",
  "Climbs trees": "Cat",
  Fetches: "Dog",
};
/** The highest flow a card has room for (FEED-20), each box with the text of the arrow to it. */
const RELEASE: readonly (readonly [box: string, text: string | null])[] = [
  ["Commit", null],
  ["Pull request", "push"],
  ["Checks", "starts"],
  ["Review", "all pass"],
  ["Merge", "approved"],
  ["Build", "on main"],
  ["Preview", "deploys"],
  ["Production", "looks right"],
];
const HIDDEN = ["Checks", "Review", "Build", "Production"];
const ITEMS = [
  { id: "undo", kind: "command", content: { task: "Undo the last commit", command: COMMAND } },
  {
    id: "proxy",
    kind: "concept",
    content: { term: "Reverse proxy", body: "A **reverse proxy** stands in front of servers." },
  },
  {
    id: "steps",
    kind: "list",
    content: {
      title: "The phases of a query",
      ordered: true,
      entries: STEPS.map((text) => ({ text })),
    },
  },
  {
    id: "animals",
    kind: "comparison",
    content: {
      title: "Cat or dog?",
      sides: ["Cat", "Dog"],
      statements: Object.entries(TRUE_FOR).map(([text, side]) => ({ text, side })),
    },
  },
  {
    id: "release",
    kind: "diagram",
    content: {
      title: "From a commit to production",
      type: "flow",
      boxes: RELEASE.map(([box]) => box),
      arrows: RELEASE.slice(1).map(([to, text], at) => ({ from: RELEASE[at]?.[0], to, text })),
      hide: HIDDEN,
    },
  },
];

let userId: string;

test.beforeAll(async () => {
  userId = await giveSource("E2E_NOTES", FEED, "Technical notes", ITEMS);
});

test.afterAll(() => removeSource(FEED));

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });
const choices = (page: Page) => page.getByRole("group").getByRole("button");

/** Waits until notablia has rated the answer, and goes on with the Enter key. */
async function goOn(page: Page) {
  await expect(button(page, w.continue)).toBeFocused();
  await page.keyboard.press("Enter");
}

/** Types an answer into the focused field and checks it. */
async function type(page: Page, field: string, answer: string) {
  await expect(page.getByRole("textbox", { name: field })).toBeFocused();
  await page.keyboard.type(answer);
  await page.keyboard.press("Enter");
}

/** Puts the diagram's labels into their places, the first one wrong at first if it `slips`. */
async function fillIn(page: Page, slips: boolean) {
  for (let left = HIDDEN.length; left > 0; left--) {
    await expect(choices(page)).toHaveCount(left);
    await expect(choices(page).first()).toBeFocused();
    // DIA-13: the place the question is about and every label are in view.
    await expect(page.locator("svg [data-marked]")).toBeInViewport({ ratio: 1 });
    for (const choice of await choices(page).all()) await expect(choice).toBeInViewport();
    // DIA-12: the question says what leads to the place.
    const id = (await page.getByRole("group").getAttribute("aria-labelledby")) ?? "";
    const question = (await page.locator(`[id="${id}"]`).textContent()) ?? "";
    const right = RELEASE.find(
      ([, text]) => text && /to place \d: ([^.]+)\./.exec(question)?.[1] === text,
    );
    if (slips && left === HIDDEN.length) {
      await button(page, HIDDEN.find((label) => label !== right?.[0]) ?? "").click();
      await expect(button(page, w.continue)).toBeInViewport({ ratio: 1 });
      await goOn(page);
      continue;
    }
    await button(page, right?.[0] ?? "").click();
  }
}

/**
 * Learns until the day is done. Everything is answered right, except that
 * `slips` types another command and misses a place once. Resolves to the
 * exercises, in order.
 */
async function learnDay(page: Page, slips = false): Promise<string[]> {
  const seen: string[] = [];
  const done = page.getByRole("heading", { level: 1, name: messages.done.title });
  const exercises = {
    flip: button(page, m.showAnswer),
    command: page.getByRole("textbox", { name: n.typeTheCommand }),
    name: page.getByRole("textbox", { name: n.whatIsItCalled }),
    order: page.getByText(e.first, { exact: true }),
    match: page.getByText(e.trueFor, { exact: true }),
    fill: page.getByText(d.which, { exact: true }),
  };
  const any = Object.values(exercises).reduce((all, one) => all.or(one), done);
  await startLearning(page).click();
  for (let step = 0; step < 20; step++) {
    await expect(any).toBeVisible();
    if (await done.isVisible()) return seen;
    if (await exercises.flip.isVisible()) {
      seen.push("flip");
      await page.keyboard.press("Space");
      await expect(button(page, new RegExp(`^${messages.session.ratings[3]}`))).toBeFocused();
      await page.keyboard.press("3");
      // The next card can be a flip card too.
      await expect(button(page, new RegExp(`^${messages.session.ratings[3]}`))).toHaveCount(0);
    } else if (await exercises.command.isVisible()) {
      seen.push("command");
      await type(page, n.typeTheCommand, slips ? "git reset --soft @~1" : `$ ${COMMAND}`);
      if (slips) {
        // EX-8: it may be right too, so the user compares and rates.
        await expect(page.getByText(n.sameOrNot)).toBeVisible();
        await expect(page.getByText(COMMAND, { exact: true })).toBeVisible();
        await expect(button(page, new RegExp(`^${messages.session.ratings[3]}`))).toBeFocused();
        await page.keyboard.press("4");
      } else {
        await goOn(page);
      }
    } else if (await exercises.name.isVisible()) {
      seen.push("name");
      // EX-5: the explanation doesn't name it.
      await expect(page.getByText("A … stands in front of servers.")).toBeVisible();
      await type(page, n.whatIsItCalled, "reverse-proxy");
      await expect(page.getByRole("heading", { level: 1, name: "Reverse proxy" })).toBeVisible();
      await goOn(page);
    } else if (await exercises.order.isVisible()) {
      seen.push("order");
      await expect(choices(page).first()).toBeFocused();
      if (slips) {
        await button(page, "Execute").click();
        await expect(page.getByText(e.notYet)).toBeVisible();
      }
      for (const text of STEPS) await button(page, text).click();
      await expect(page.getByText(e.mistakes(slips ? 1 : 0)).first()).toBeVisible();
      await goOn(page);
    } else if (await exercises.fill.isVisible()) {
      seen.push("fill");
      await fillIn(page, slips);
      await expect(page.getByText(e.mistakes(slips ? 1 : 0)).first()).toBeVisible();
      await goOn(page);
    } else {
      seen.push("match");
      for (let at = 1; at <= Object.keys(TRUE_FOR).length; at++) {
        await expect(page.getByText(e.question(at, 4), { exact: true })).toBeVisible();
        for (const [text, side] of Object.entries(TRUE_FOR)) {
          if (!(await page.getByText(text, { exact: true }).isVisible())) continue;
          await button(page, side).click();
          break;
        }
      }
      await goOn(page);
    }
  }
  throw new Error("the day doesn't end");
}

test("EX-1 to EX-12, DIA-7 to DIA-13: commands, concepts, lists, comparisons and diagrams come as flip cards, then to type, order, match and fill in, also offline", async ({
  context,
  page,
}) => {
  // Lower than the diagram, so that it has to scroll (DIA-13).
  await page.setViewportSize({ width: 1280, height: 600 });
  await context.addInitScript(shiftClock, BEHIND);
  await page.goto("/");
  await setBehind(page, 30 * DAY);
  await signInBuild(context, page, "E2E_NOTES");

  const first = await learnDay(page);
  expect(first.slice(0, 5)).toEqual(["flip", "flip", "flip", "flip", "flip"]);
  expect(first.slice(5).sort()).toEqual(["command", "fill", "match", "name", "order"]);

  await page.getByRole("button", { name: messages.done.backToHome }).click();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await setBehind(page, 5 * MINUTE);
  await page.reload();
  const second = await learnDay(page, true);
  expect(second.sort()).toEqual(["command", "fill", "flip", "match", "order"]);

  // SYNC-1: back online, every rating reaches the account, one card per item (EX-1).
  await page.getByRole("button", { name: messages.done.backToHome }).click();
  await context.setOffline(false);
  await openAccountMenu(page);
  await expect(page.getByText(messages.sync.saved)).toBeVisible({ timeout: 15_000 });
  const ratings: Record<string, number[]> = {};
  for (const [skill, rating] of await storedRatings(userId, FEED)) {
    ratings[skill] = [...(ratings[skill] ?? []), rating];
  }
  expect(ratings).toEqual({
    "undo/recall": [3, 3, 4],
    "proxy/recall": [3, 3, 3],
    "steps/recall": [3, 3, 2],
    "animals/recall": [3, 3, 3],
    "release/recall": [3, 3, 2],
  });
});
