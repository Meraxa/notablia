import { createScheduler, markedSkills, rateAndRecord } from "@notablia/scheduler";
import type { Table } from "dexie";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deviceDb, SOURCE_DEFAULTS } from "./db";
import {
  clearAccountData,
  type Recorded,
  recordMarks,
  recordResets,
  recordReview,
  unsavedReviewCount,
} from "./device-data";
import { forgetMarks, readMarked } from "./marks";
import { openSession } from "./session";
import { readStart } from "./start";
import { type AccountEvent, type EventsApi, fetchEvents, markLoaded, uploadEvents } from "./sync";

const REVISION = "sha256:r";
const at = (minutes: number) => new Date(Date.UTC(2026, 11, 10, 8, minutes));
const word = (id: string, feed = "f"): Recorded => ({
  skills: [`${feed}/${id}/understand`, `${feed}/${id}/produce`],
  revision: REVISION,
});
const words = (count: number) => Array.from({ length: count }, (_, i) => word(`w${i}`));

/** The marked skills, checked against what their events say (DEV-20). */
async function marked(): Promise<string[]> {
  const db = deviceDb();
  const events = await db.markEvents.toArray();
  const own = [...(await readMarked(db))].sort();
  const skills = markedSkills(events);
  expect(own).toEqual([...skills].sort());
  const others = new Set(events.flatMap(({ skillId }) => (skills.has(skillId) ? [] : [skillId])));
  expect(await db.takenBack.toCollection().primaryKeys()).toEqual([...others].sort());
  return own;
}

/** An account that holds these events and takes no others. */
const holding = (events: readonly Omit<AccountEvent, "number">[]): EventsApi => ({
  save: async () => {},
  fetch: async (after, limit) =>
    events.map((event, i) => ({ ...event, number: i + 1 })).slice(after, after + limit),
});

function elsewhere(kind: "mark" | "unmark" | "reset", skill_id: string, when: Date, id: string) {
  const time = when.toISOString();
  return {
    ...{ id, kind, skill_id, revision: REVISION, rating: null, feedback: null },
    ...{ shown_at: time, answered_at: time, utc_offset: 60 },
  };
}

beforeEach(() => clearAccountData());

describe("DEV-20: which skills are marked follows the events", () => {
  it("after a mark, a taking back and a start over", async () => {
    await recordMarks([word("a"), word("b"), word("c")], "mark", at(0));
    expect(await marked()).toHaveLength(6);
    await recordMarks([word("a")], "unmark", at(1));
    expect(await marked()).toHaveLength(4);
    await recordResets([word("b"), word("d")], at(2));
    expect(await marked()).toEqual([...word("c").skills].sort());
    // Only the marked word is taken back.
    const back = await deviceDb().markEvents.where("markedAt").equals(at(2)).toArray();
    expect(back.map(({ skillId, kind }) => [kind, skillId]).sort()).toEqual(
      word("b")
        .skills.map((skillId) => ["unmark", skillId])
        .sort(),
    );
  });

  it("after another device's events, in both orders of arrival", async () => {
    const [skill = ""] = word("a").skills;
    const mark = elsewhere("mark", skill, at(1), "e1");
    const unmark = elsewhere("unmark", skill, at(2), "e2");
    for (const events of [
      [mark, unmark],
      [unmark, mark],
    ]) {
      await clearAccountData();
      await markLoaded();
      await fetchEvents(holding(events.slice(0, 1)));
      expect(await marked()).toEqual(events[0] === mark ? [skill] : []);
      await fetchEvents(holding(events));
      expect(await marked()).toEqual([]);
    }
  });

  it("after a sync that brings what came before the device's own decision", async () => {
    await markLoaded();
    const [skill = ""] = word("a").skills;
    await recordMarks([word("a")], "mark", at(5));
    await fetchEvents(holding([elsewhere("unmark", skill, at(1), "e1")]));
    expect(await marked()).toHaveLength(2);
    await uploadEvents(holding([]));
    expect(await unsavedReviewCount()).toBe(0);
    expect(await marked()).toHaveLength(2);
  });

  it("after a first load of several pages", async () => {
    const skills = words(1200).flatMap((item) => item.skills);
    const events = [
      ...skills.map((skill, i) => elsewhere("mark", skill, at(1), `m${i}`)),
      ...skills.slice(0, 1000).map((skill, i) => elsewhere("unmark", skill, at(2), `u${i}`)),
    ];
    await fetchEvents(holding(events));
    expect(await marked()).toHaveLength(1400);
  });

  it("after a source left with its events (HOST-14)", async () => {
    await recordMarks([word("a"), word("a", "f1"), word("a", "f10")], "mark", at(0));
    await forgetMarks("f1/", deviceDb());
    expect((await marked()).map((skill) => skill.split("/")[0])).toEqual(["f", "f", "f10", "f10"]);
  });
});

it("DEV-17: Today and a session read no mark events, and no resets of skills without a rating", async () => {
  const db = deviceDb();
  await db.sources.put({
    ...{ feedId: "f", url: null, versionId: "v1", title: "Words", author: null, homepage: null },
    ...{ description: null, license: null, credits: null, itemCount: 3, origin: null },
    ...{ addedAt: at(0), ...SOURCE_DEFAULTS },
  });
  await db.items.bulkAdd(
    ["a", "b", "c"].map((itemId, position) => ({
      ...{ feedId: "f", itemId, position, revision: REVISION, url: null },
      ...{ kind: "concept", policy: "memorize", content: { term: itemId, body: itemId } },
    })),
  );
  const skill = (id: string) => ({ skills: [`f/${id}/recall`], revision: REVISION });
  await recordMarks([skill("a")], "mark", at(1));
  await recordResets([skill("b"), skill("c")], at(1));
  const reads = ([db.markEvents, db.resetEvents] as Table[]).flatMap((table) => [
    vi.spyOn(table, "toArray"),
    vi.spyOn(table, "toCollection"),
    vi.spyOn(table, "where"),
  ]);
  expect(await readStart(at(2), "account", "Europe/Berlin")).toMatchObject({ newToday: 2 });
  const learning = await openSession(await createScheduler(), at(2), "Europe/Berlin", "account");
  expect(learning.session.newItems).toEqual(["f/b/recall", "f/c/recall"]);
  for (const read of reads) expect(read).not.toHaveBeenCalled();
});

describe("DEV-21: one action on many items is one step", () => {
  const many = words(6250);

  it("writes 12,500 marks, and takes them all back", async () => {
    await recordMarks(many, "mark", at(0));
    expect(await marked()).toHaveLength(12_500);
    await recordMarks(many, "unmark", at(1));
    expect(await marked()).toEqual([]);
    expect(await unsavedReviewCount()).toBe(25_000);
  }, 60_000);

  it("writes nothing when a write in the middle fails", async () => {
    const db = deviceDb();
    await recordMarks([word("w0")], "mark", at(0));
    const failing = word("w3000").skills[0];
    const fail = (_: unknown, row: { skillId: string }) => {
      if (row.skillId === failing) throw new DOMException("", "QuotaExceededError");
    };
    const before = await marked();

    db.markEvents.hook("creating", fail);
    await expect(recordMarks(many, "mark", at(1))).rejects.toThrow();
    db.markEvents.hook("creating").unsubscribe(fail);
    expect(await db.markEvents.count()).toBe(2);
    expect(await marked()).toEqual(before);

    // A start over takes the mark back first: that is undone, too.
    db.resetEvents.hook("creating", fail);
    await expect(recordResets(many, at(1))).rejects.toThrow();
    db.resetEvents.hook("creating").unsubscribe(fail);
    expect(await db.resetEvents.count()).toBe(0);
    expect(await marked()).toEqual(before);
  }, 60_000);

  it("keeps the cards when the last write of a start over fails", async () => {
    const db = deviceDb();
    const scheduler = await createScheduler();
    const item = word("a");
    for (const skillId of item.skills) {
      const times = { shownAt: at(0), ratedAt: at(0), utcOffset: 60 };
      const { card, event } = rateAndRecord(scheduler, {
        ...{ skillId, revision: REVISION, card: undefined, rating: 3 },
        ...times,
      });
      await recordReview(event, card);
    }
    vi.spyOn(db.cards, "bulkDelete").mockRejectedValueOnce(
      new DOMException("", "QuotaExceededError"),
    );
    await expect(recordResets([item], at(1))).rejects.toThrow();
    expect(await db.cards.count()).toBe(2);
    expect(await db.resetEvents.count()).toBe(0);
  });
});
