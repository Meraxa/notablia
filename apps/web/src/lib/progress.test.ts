import { createScheduler, rateAndRecord } from "@notablia/scheduler";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deviceDb, SET_ASIDE, SOURCE_DEFAULTS, WAITING } from "./db";
import { clearAccountData, recordMarks, recordReview } from "./device-data";
import { type Progress, progressFile } from "./progress";
import { changeSetting } from "./settings";
import { type AccountEvent, type EventsApi, fetchEvents } from "./sync";

const REVISION = `sha256:${"a".repeat(64)}`;
const at = (minute: number) => new Date(Date.UTC(2026, 11, 26, 18, minute));
/** An ID as the app makes them: they sort by time. */
const id = (minute: number) => `01942f00-0000-7000-8000-0000000000${minute}`;
const read = async () => JSON.parse((await progressFile(at(59))).text) as Progress;

beforeEach(() => clearAccountData());
afterEach(() => clearAccountData());

describe("the progress file", () => {
  it("holds events of every kind, oldest first, also those not saved or set aside, with the fields the account takes (PROG-2, PROG-4)", async () => {
    const db = deviceDb();
    const common = { revision: REVISION, utcOffset: 60 };
    // Made in another order than the tables are read in.
    await db.studyEvents.add({ ...common, id: id(10), skillId: "f/l/study", studiedAt: at(10) });
    await db.resetEvents.add({
      ...common,
      id: id(11),
      skillId: "f/a/recall",
      resetAt: at(11),
      unsaved: SET_ASIDE,
    });
    await db.resurfaceEvents.add({
      ...common,
      id: id(12),
      skillId: "f/q/resurface",
      feedback: "less",
      shownAt: at(11),
      givenAt: at(12),
    });
    await db.reviews.add({
      ...common,
      id: id(13),
      skillId: "f/a/recall",
      rating: 3,
      shownAt: at(12),
      ratedAt: at(13),
      unsaved: WAITING,
    });

    const fields = { revision: REVISION, rating: null, feedback: null, utc_offset: 60 };
    expect((await read()).events).toEqual([
      {
        ...fields,
        id: id(10),
        kind: "study",
        skill_id: "f/l/study",
        shown_at: "2026-12-26T18:10:00.000Z",
        answered_at: "2026-12-26T18:10:00.000Z",
      },
      {
        ...fields,
        id: id(11),
        kind: "reset",
        skill_id: "f/a/recall",
        shown_at: "2026-12-26T18:11:00.000Z",
        answered_at: "2026-12-26T18:11:00.000Z",
      },
      {
        ...fields,
        id: id(12),
        kind: "resurface",
        skill_id: "f/q/resurface",
        feedback: "less",
        shown_at: "2026-12-26T18:11:00.000Z",
        answered_at: "2026-12-26T18:12:00.000Z",
      },
      {
        ...fields,
        id: id(13),
        kind: "review",
        skill_id: "f/a/recall",
        rating: 3,
        shown_at: "2026-12-26T18:12:00.000Z",
        answered_at: "2026-12-26T18:13:00.000Z",
      },
    ]);
  });

  it("PROG-6: exports marks and takings back even before upload, without a rating or feedback", async () => {
    const skills = ["f/word/understand", "f/word/produce"];
    await recordMarks([{ skills: skills, revision: REVISION }], "mark", at(10));
    await recordMarks([{ skills: skills, revision: REVISION }], "unmark", at(11));
    const { events } = await read();
    for (const [kind, moment] of [
      ["mark", at(10)],
      ["unmark", at(11)],
    ] as const) {
      const both = events.filter((event) => event.kind === kind);
      expect(both.map((event) => event.skill_id).sort()).toEqual([...skills].sort());
      for (const event of both)
        expect(event).toMatchObject({
          revision: REVISION,
          rating: null,
          feedback: null,
          shown_at: moment.toISOString(),
          answered_at: moment.toISOString(),
        });
    }
  });

  it("is named after the day on the device, and holds the sources and the changed settings (PROG-3)", async () => {
    await deviceDb().sources.put({
      ...SOURCE_DEFAULTS,
      feedId: "f",
      url: null,
      origin: "repository",
      versionId: "v",
      title: "English vocabulary",
      author: "Somebody",
      homepage: null,
      description: null,
      license: null,
      credits: null,
      itemCount: 1,
      addedAt: at(0),
    });
    await changeSetting("new-per-day", 15);

    // Shortly after midnight in Berlin, it's still the day before in UTC.
    vi.stubEnv("TZ", "Europe/Berlin");
    const file = await progressFile(new Date("2026-01-04T23:10:00Z"));
    vi.unstubAllEnvs();
    expect(file.name).toBe("notablia-progress-2026-01-05.json");
    expect(await read()).toEqual({
      format: 1,
      madeAt: "2026-12-26T18:59:00.000Z",
      sources: [{ id: "f", title: "English vocabulary", url: null }],
      settings: { "new-per-day": 15 },
      events: [],
    });
  });

  it("holds no content of items, no sounds and no search history (PROG-5)", async () => {
    const db = deviceDb();
    await db.items.add({
      feedId: "f",
      itemId: "secret-item",
      position: 0,
      revision: REVISION,
      kind: "concept",
      policy: "memorize",
      content: { term: "secret-term", body: "secret-body" },
      url: null,
    });
    await db.searchHistory.add({ feedId: "f", itemId: "secret-item", openedAt: at(0) });
    await db.media.add({ sha256: "secret-sound" });
    expect((await progressFile(at(59))).text).not.toContain("secret");
  });

  it("brings back the same cards on another device (PROG-4)", async () => {
    const db = deviceDb();
    const scheduler = await createScheduler();
    for (const minute of [10, 11, 12]) {
      const { card, event } = rateAndRecord(scheduler, {
        skillId: "f/a/recall",
        revision: REVISION,
        card: await db.cards.get("f/a/recall"),
        rating: 3,
        shownAt: at(minute),
        ratedAt: at(minute),
        utcOffset: 60,
      });
      await recordReview(event, card);
    }
    const cards = await db.cards.toArray();
    const { events } = await read();

    await clearAccountData();
    expect(await deviceDb().cards.count()).toBe(0);
    const stored: AccountEvent[] = events.map((event, i) => ({ ...event, number: i + 1 }));
    const account: EventsApi = {
      save: async () => {},
      fetch: async (after, limit) => stored.filter((e) => e.number > after).slice(0, limit),
    };
    await fetchEvents(account, deviceDb());
    expect(await deviceDb().cards.toArray()).toEqual(cards);
  });
});
