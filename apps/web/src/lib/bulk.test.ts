import { liveQuery } from "dexie";
import { beforeEach, describe, expect, it } from "vitest";
import { deleteRows, ofSkills } from "./bulk";
import { deviceDb, type MarkedRow } from "./db";
import { clearAccountData, recordMarks, recordResets } from "./device-data";
import { type EventsApi, uploadEvents } from "./sync";

const at = new Date("2026-12-28T10:00:00Z");
const item = (name: string) => ({ skills: [`feed/${name}/recall`], revision: "sha256:a" });
const named = (count: number) => Array.from({ length: count }, (_, i) => `${i}`);

beforeEach(() => clearAccountData());

it("ofSkills reads the events of the given skills, and no others", async () => {
  const db = deviceDb();
  await recordResets(["a", "b", "c"].map(item), at);
  await recordResets([item("a")], new Date(at.getTime() + 1));
  const found = await ofSkills(db.resetEvents, new Set(["feed/a/recall", "feed/c/recall", "x"]));
  expect(found.map(({ skillId }) => skillId)).toEqual([
    "feed/a/recall",
    "feed/a/recall",
    "feed/c/recall",
  ]);
});

it("deleteRows leaves every other row, also when it deletes thousands", async () => {
  const db = deviceDb();
  const rows: MarkedRow[] = named(1200).map((id) => ({
    ...{ skillId: id, kind: "mark", markedAt: at, id },
  }));
  const keys = rows.map(({ skillId }) => skillId);
  await db.marked.bulkAdd([...rows, { skillId: "other", kind: "mark", markedAt: at, id: "x" }]);
  await deleteRows(db.marked, keys);
  expect(await db.marked.toCollection().primaryKeys()).toEqual(["other"]);
  await db.marked.bulkAdd(rows);
  await deleteRows(db.marked, [...keys, "other", "never there"]);
  expect(await db.marked.count()).toBe(0);
});

describe("SYNC-17: an upload of thousands of events", () => {
  it("doesn't make open pages read again what it doesn't change", async () => {
    const db = deviceDb();
    await recordResets([item("shown")], at);
    const api: EventsApi = { save: async () => {}, fetch: async () => [] };
    await uploadEvents(api);
    let reads = 0;
    const subscription = liveQuery(() => {
      reads++;
      return ofSkills(db.resetEvents, ["feed/shown/recall"]);
    }).subscribe(() => {});
    try {
      await expect.poll(() => reads).toBe(1);
      const others = named(700).map(item);
      await recordResets(others, new Date(at.getTime() + 1000));
      await recordMarks(others, "mark", at);
      await expect.poll(() => db.resetEvents.count()).toBe(701);
      const before = reads;
      await uploadEvents(api);
      expect(await db.resetEvents.where("unsaved").equals(1).count()).toBe(0);
      // A change reported late would come with the next task.
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(reads).toBe(before);
    } finally {
      subscription.unsubscribe();
    }
  });
});
