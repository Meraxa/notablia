import { createScheduler, RATINGS, rateAndRecord, recordFeedback } from "@notablia/scheduler";
import { beforeEach, describe, expect, it } from "vitest";
import {
  deviceDb,
  type ItemRow,
  PAUSED_INDEFINITELY,
  recallSkill,
  resurfaceSkill,
  SOURCE_DEFAULTS,
} from "./db";
import { clearAccountData, recordReview } from "./device-data";
import { readStart } from "./start";
import { readStatistics } from "./statistics";

const TZ = "Europe/Berlin";
const now = new Date("2026-12-23T10:00:00Z");
const yesterday = new Date("2026-12-22T10:00:00Z");
const scheduler = await createScheduler();

const item = (feedId: string, itemId: string, change: Partial<ItemRow> = {}): ItemRow => ({
  feedId,
  itemId,
  position: 0,
  revision: "sha256:r",
  kind: "concept",
  policy: "memorize",
  content: { term: itemId, body: "Body" },
  url: null,
  ...change,
});

async function addSource(feedId: string, addedAt: string, items: ItemRow[]) {
  await deviceDb().sources.put({
    feedId,
    url: `https://example.com/${feedId}.json`,
    versionId: `${feedId}-v1`,
    title: `Source ${feedId}`,
    author: null,
    homepage: null,
    description: null,
    license: null,
    credits: null,
    itemCount: items.length,
    origin: null,
    addedAt: new Date(addedAt),
    ...SOURCE_DEFAULTS,
  });
  await deviceDb().items.bulkPut(items);
}

/** A first rating of Good comes back within the hour. */
async function rate(feedId: string, itemId: string, at: Date) {
  const { event, card } = rateAndRecord(scheduler, {
    skillId: recallSkill(feedId, itemId),
    revision: "sha256:r",
    card: undefined,
    rating: RATINGS.good,
    shownAt: at,
    ratedAt: at,
    utcOffset: 60,
  });
  await recordReview(event, card);
}

/** Makes a rated card due tomorrow. */
async function dueTomorrow(feedId: string, itemId: string) {
  await deviceDb().cards.update(recallSkill(feedId, itemId), {
    dueAt: new Date("2026-12-24T10:00:00Z"),
  });
}

const read = () => readStatistics(now, TZ);
const learnedCards = async () =>
  (await read())?.history.reduce((sum, { count }) => sum + count, 0) ?? 0;

beforeEach(() => clearAccountData());

describe("STAT-2: before the first session", () => {
  it("has nothing to show with a source but no rating, and something after one", async () => {
    await addSource("a", "2026-12-01", [item("a", "x")]);
    expect(await read()).toBeNull();
    await rate("a", "x", now);
    expect(await read()).not.toBeNull();
  });

  it("has something to show after a feedback on a quote alone", async () => {
    await deviceDb().resurfaceEvents.add(
      recordFeedback({
        skillId: resurfaceSkill("a", "q"),
        revision: "sha256:r",
        feedback: "more",
        shownAt: now,
        givenAt: now,
        utcOffset: 60,
      }),
    );
    expect((await read())?.quotes).toEqual({ cameBack: 1, more: 1, less: 0 });
  });
});

describe("STAT-4: every event counts", () => {
  it("keeps the cards of paused and removed sources in the history", async () => {
    await addSource("a", "2026-12-01", [item("a", "x")]);
    await rate("a", "x", yesterday);
    await rate("gone", "y", yesterday);
    await deviceDb().sources.update("a", { pausedUntil: PAUSED_INDEFINITELY });
    expect(await learnedCards()).toBe(2);
  });
});

describe("STAT-8: the forecast", () => {
  it("leaves out paused sources, items a source no longer holds, and reference items", async () => {
    await addSource("a", "2026-12-01", [item("a", "x"), item("a", "ref", { policy: "reference" })]);
    await addSource("b", "2026-12-02", [item("b", "y")]);
    for (const [feedId, itemId] of [
      ["a", "x"],
      ["a", "ref"],
      ["a", "removed"],
      ["b", "y"],
    ]) {
      await rate(feedId, itemId, yesterday);
      await dueTomorrow(feedId, itemId);
    }
    expect((await readStart(now, "user", TZ)).forecast[0]).toEqual({ day: "2026-12-24", count: 2 });
    await deviceDb().sources.update("b", { pausedUntil: PAUSED_INDEFINITELY });
    expect((await readStart(now, "user", TZ)).forecast[0]).toEqual({ day: "2026-12-24", count: 1 });
  });
});
