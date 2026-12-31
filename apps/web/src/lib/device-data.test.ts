import { createScheduler, markedSkills, RATINGS, rateAndRecord } from "@notablia/scheduler";
import { beforeEach, describe, expect, it } from "vitest";
import { DATABASE_NAME, deviceDb, SOURCE_DEFAULTS } from "./db";
import {
  claimDeviceFor,
  clearAccountData,
  hasStoredSession,
  recordMarks,
  recordResets,
  recordReview,
  SESSION_STORAGE_KEY,
  storedAccount,
  unsavedReviewCount,
} from "./device-data";
import { PENDING_SIGN_OUT_KEY } from "./pending-sign-out";
import { isLoaded, markLoaded } from "./sync";

const scheduler = await createScheduler();
const alice = { id: "a", name: "Alice", email: "alice@example.com" };

function rating(skillId: string, at: Date) {
  return rateAndRecord(scheduler, {
    skillId,
    revision: "sha256:r",
    card: undefined,
    rating: RATINGS.good,
    shownAt: at,
    ratedAt: at,
    utcOffset: 60,
  });
}

const source = {
  feedId: "f1",
  url: "https://example.com/learn.json",
  versionId: "v1",
  title: "Notes",
  author: null,
  homepage: null,
  description: null,
  license: null,
  credits: null,
  itemCount: 1,
  origin: null,
  addedAt: new Date("2026-12-06T10:00:00Z"),
  ...SOURCE_DEFAULTS,
};

beforeEach(async () => {
  await clearAccountData();
  localStorage.clear();
});

describe("clearAccountData (ACC-10)", () => {
  it("removes the app's keys but keeps a waiting sign-out and other keys", async () => {
    localStorage.setItem("notablia.account", "a");
    localStorage.setItem("notablia.settings", "{}");
    localStorage.setItem(PENDING_SIGN_OUT_KEY, "{}");
    localStorage.setItem("someone-else", "x");
    await clearAccountData();
    expect(Object.keys(localStorage).sort()).toEqual([PENDING_SIGN_OUT_KEY, "someone-else"]);
  });

  it("deletes the local database, even while it is open", async () => {
    await deviceDb().sources.put(source);
    await clearAccountData();
    expect((await indexedDB.databases()).map((db) => db.name)).not.toContain(DATABASE_NAME);
    expect(await deviceDb().sources.count()).toBe(0);
  });
});

describe("claimDeviceFor (ACC-8)", () => {
  it("keeps the data when the same account signs in again", async () => {
    await claimDeviceFor(alice);
    await deviceDb().sources.put(source);
    await claimDeviceFor({ ...alice, name: "Alice B." });
    expect(await deviceDb().sources.count()).toBe(1);
    expect(storedAccount()).toEqual({ ...alice, name: "Alice B." });
  });

  it("deletes another account's data first", async () => {
    await claimDeviceFor(alice);
    await deviceDb().sources.put(source);
    localStorage.setItem("notablia.settings", "{}");
    await claimDeviceFor({ id: "b", name: "Bob", email: "bob@example.com" });
    expect(await deviceDb().sources.count()).toBe(0);
    expect(localStorage.getItem("notablia.settings")).toBeNull();
    expect(storedAccount()?.id).toBe("b");
  });

  it("deletes data whose account entry can't be read", async () => {
    await deviceDb().sources.put(source);
    localStorage.setItem("notablia.account", "not json");
    await claimDeviceFor(alice);
    expect(await deviceDb().sources.count()).toBe(0);
    expect(storedAccount()).toEqual(alice);
  });

  it("keeps the backend client's session, which sign-in just stored", async () => {
    localStorage.setItem(`${SESSION_STORAGE_KEY}:session`, "{}");
    await claimDeviceFor(alice);
    await claimDeviceFor({ id: "b", name: "Bob", email: "bob@example.com" });
    expect(hasStoredSession()).toBe(true);
  });
});

describe("what the device needs to start offline (DEV-9)", () => {
  it("reads the stored account, and nothing from a broken entry", () => {
    expect(storedAccount()).toBeNull();
    localStorage.setItem("notablia.account", "not json");
    expect(storedAccount()).toBeNull();
    localStorage.setItem("notablia.account", JSON.stringify(alice));
    expect(storedAccount()).toEqual(alice);
  });

  it("knows whether a session is on the device and the account's data is loaded (SYNC-9)", async () => {
    expect(hasStoredSession()).toBe(false);
    expect(await isLoaded()).toBe(false);
    localStorage.setItem(`${SESSION_STORAGE_KEY}:session`, "{}");
    // Sources alone don't make a device loaded: the history may still be missing.
    await deviceDb().sources.put(source);
    expect(await isLoaded()).toBe(false);
    await markLoaded();
    expect(hasStoredSession()).toBe(true);
    expect(await isLoaded()).toBe(true);
  });
});

describe("DEV-2, DEV-3: a rating is stored in one transaction, and only added", () => {
  it("stores the review event and the card's new state together", async () => {
    const { event, card } = rating("f1/a/recall", new Date("2026-12-06T10:00:00Z"));
    await recordReview(event, card);
    expect(await deviceDb().reviews.get(event.id)).toEqual({ ...event, unsaved: 1 });
    expect(await deviceDb().cards.get("f1/a/recall")).toEqual(card);
  });

  it("refuses an event that is already stored, and keeps the card as it was", async () => {
    const first = rating("f1/a/recall", new Date("2026-12-06T10:00:00Z"));
    await recordReview(first.event, first.card);
    const changed = scheduler.rate(first.card, RATINGS.again, new Date("2026-12-06T10:10:00Z"));
    await expect(recordReview(first.event, changed)).rejects.toThrow();
    expect(await deviceDb().cards.get("f1/a/recall")).toEqual(first.card);
    expect(await deviceDb().reviews.count()).toBe(1);
  });
});

it("SCH-30: a decision counts, also when the one before came from a clock that is ahead", async () => {
  const db = deviceDb();
  const skills = ["f1/a/understand", "f1/a/produce"];
  const ahead = new Date("2026-12-06T10:30:00Z");
  const now = new Date("2026-12-06T10:00:00Z");
  const marked = async () => [...markedSkills(await db.markEvents.toArray())].sort();
  await recordMarks([{ skills: skills, revision: "sha256:r" }], "mark", ahead);
  const back = await recordMarks([{ skills: skills, revision: "sha256:r" }], "unmark", now);
  expect(back.map(({ markedAt }) => markedAt.getTime() - ahead.getTime())).toEqual([1, 1]);
  expect(await marked()).toEqual([]);
  await recordMarks([{ skills: skills, revision: "sha256:r" }], "mark", now);
  expect(await marked()).toEqual([...skills].sort());
  await recordResets([{ skills, revision: "sha256:new" }], now);
  expect(await marked()).toEqual([]);
  // Another item keeps the device's time.
  const [other] = await recordMarks(
    [{ skills: ["f1/b/recall"], revision: "sha256:r" }],
    "mark",
    now,
  );
  expect(other?.markedAt).toEqual(now);
});

it("DEV-15, DEV-20: a failed write rolls back both directions of the word", async () => {
  const db = deviceDb();
  const skills = ["f1/a/understand", "f1/a/produce"];
  const at = new Date("2026-12-06T10:00:00Z");
  const failSecond = (_id: string, row: { skillId: string }) => {
    if (row.skillId === skills[1]) throw new DOMException("", "QuotaExceededError");
  };
  db.markEvents.hook("creating", failSecond);
  await expect(
    recordMarks([{ skills: skills, revision: "sha256:r" }], "mark", at),
  ).rejects.toThrow();
  expect(await db.markEvents.count()).toBe(0);
  db.markEvents.hook("creating").unsubscribe(failSecond);
  await recordMarks([{ skills: skills, revision: "sha256:r" }], "mark", at);
  expect(await unsavedReviewCount()).toBe(2);
});

describe("DEV-4: every review is unsaved until reviews sync", () => {
  it("counts every review on the device", async () => {
    expect(await unsavedReviewCount()).toBe(0);
    for (const [i, skill] of ["f1/a/recall", "f1/b/recall", "f1/a/recall"].entries()) {
      const { event, card } = rating(skill, new Date(Date.UTC(2026, 11, 6, 10, i)));
      await recordReview(event, card);
    }
    expect(await unsavedReviewCount()).toBe(3);
  });
});

describe("UPD-11: starting skills over", () => {
  it("records a reset per skill and deletes its card, in one go, marked unsaved", async () => {
    const at = new Date("2026-12-12T08:00:00Z");
    const card = scheduler.rate(scheduler.newCard("f1/a/recall", at), 3, at);
    await deviceDb().cards.put(card);
    const events = await recordResets(
      [{ skills: ["f1/a/recall"], revision: "sha256:new" }],
      new Date("2026-12-12T09:00:00Z"),
    );
    expect(events).toEqual([
      expect.objectContaining({ skillId: "f1/a/recall", revision: "sha256:new" }),
    ]);
    expect(await deviceDb().resetEvents.toArray()).toEqual([
      expect.objectContaining({ id: events[0]?.id, unsaved: 1 }),
    ]);
    expect(await deviceDb().cards.get("f1/a/recall")).toBeUndefined();
    expect(await unsavedReviewCount()).toBe(1);
  });
});
