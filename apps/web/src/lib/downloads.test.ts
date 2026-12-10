import { beforeEach, describe, expect, it, vi } from "vitest";
import { deviceDb, type ItemRow, type SourceRow } from "./db";
import { clearAccountData } from "./device-data";
import { downloadSources, keepStorage, PAGE_SIZE, type SourcesApi } from "./downloads";
import { oneAtATime } from "./one-at-a-time";

function source(feedId: string, versionId: string, itemCount: number): SourceRow {
  return {
    feedId,
    url: `https://example.com/${feedId}.json`,
    versionId,
    title: feedId,
    author: null,
    homepage: null,
    itemCount,
    addedAt: new Date("2026-12-06T10:00:00Z"),
  };
}

function item(feedId: string, versionId: string, position: number): ItemRow {
  return {
    feedId,
    itemId: `i${position}`,
    position,
    revision: `sha256:${versionId}-${position}`,
    kind: "concept",
    policy: "memorize",
    content: { term: `Term ${position} of ${versionId}`, body: "Body" },
    url: null,
  };
}

/** A backend with the given subscriptions, each version holding `itemCount` items. */
function api(subscriptions: SourceRow[], failOn?: string): SourcesApi & { reads: string[] } {
  const reads: string[] = [];
  return {
    reads,
    subscriptions: async () => subscriptions,
    async items(feedId, versionId, offset, limit) {
      reads.push(`${versionId}@${offset}`);
      if (versionId === failOn && offset > 0) throw new Error("connection lost");
      const count = subscriptions.find((s) => s.versionId === versionId)?.itemCount ?? 0;
      return Array.from({ length: Math.max(0, Math.min(limit, count - offset)) }, (_, i) =>
        item(feedId, versionId, offset + i),
      );
    },
  };
}

const keep = vi.fn(async () => {});

beforeEach(async () => {
  await clearAccountData();
  keep.mockClear();
});

describe("DEV-5: downloading what the device doesn't have", () => {
  it("downloads every subscribed source with all its items, page by page", async () => {
    const backend = api([source("f1", "v1", 2), source("f2", "v2", PAGE_SIZE + 5)]);
    expect(await downloadSources(backend, deviceDb(), keep)).toBe(2);
    expect(await deviceDb().sources.count()).toBe(2);
    expect(await deviceDb().items.where("feedId").equals("f2").count()).toBe(PAGE_SIZE + 5);
    expect(backend.reads).toEqual(["v1@0", "v2@0", `v2@${PAGE_SIZE}`]);
  });

  it("skips a source whose accepted version is already on the device", async () => {
    const backend = api([source("f1", "v1", 2)]);
    await downloadSources(backend, deviceDb(), keep);
    backend.reads.length = 0;
    expect(await downloadSources(backend, deviceDb(), keep)).toBe(0);
    expect(backend.reads).toEqual([]);
  });
});

describe("KIND-4, KIND-5: every kind reaches the device", () => {
  it("keeps items of kinds this app doesn't learn, with their content as one object", async () => {
    const quote: ItemRow = {
      feedId: "f1",
      itemId: "q",
      position: 0,
      revision: "sha256:q",
      kind: "quote",
      policy: "resurface",
      content: { text: "Everywhere means nowhere.", work: { type: "book", title: "Letters" } },
      url: null,
    };
    const backend: SourcesApi = {
      subscriptions: async () => [source("f1", "v1", 1)],
      items: async () => [quote],
    };
    await downloadSources(backend, deviceDb(), keep);
    expect(await deviceDb().items.toArray()).toEqual([quote]);
  });
});

describe("DEV-6: a source's items are replaced in one transaction", () => {
  it("replaces the items of a source whose accepted version changed", async () => {
    await downloadSources(api([source("f1", "v1", 3)]), deviceDb(), keep);
    await downloadSources(api([source("f1", "v2", 2)]), deviceDb(), keep);
    const items = await deviceDb().items.where("feedId").equals("f1").sortBy("position");
    expect(items.map((i) => i.revision)).toEqual(["sha256:v2-0", "sha256:v2-1"]);
    expect((await deviceDb().sources.get("f1"))?.versionId).toBe("v2");
  });

  it("writes nothing of a source whose download fails half way", async () => {
    await downloadSources(api([source("f1", "v1", 3)]), deviceDb(), keep);
    const failing = api([source("f1", "v2", PAGE_SIZE + 1)], "v2");
    await expect(downloadSources(failing, deviceDb(), keep)).rejects.toThrow("connection lost");
    expect((await deviceDb().sources.get("f1"))?.versionId).toBe("v1");
    expect(await deviceDb().items.where("feedId").equals("f1").count()).toBe(3);
  });

  it("leaves the review log and the cards alone", async () => {
    const review = {
      id: "r1",
      skillId: "f1/i0/recall",
      revision: "sha256:v1-0",
      rating: 3 as const,
      shownAt: new Date(),
      ratedAt: new Date(),
      utcOffset: 60,
    };
    await deviceDb().reviews.add(review);
    await downloadSources(api([source("f1", "v2", 1)]), deviceDb(), keep);
    expect(await deviceDb().reviews.toArray()).toEqual([review]);
  });
});

describe("DEV-8: keeping the storage", () => {
  it("asks to keep the storage once sources have arrived, not when nothing did", async () => {
    await downloadSources(api([]), deviceDb(), keep);
    expect(keep).not.toHaveBeenCalled();
    await downloadSources(api([source("f1", "v1", 1)]), deviceDb(), keep);
    expect(keep).toHaveBeenCalledOnce();
  });

  it("asks the browser only when the storage isn't kept already", async () => {
    const persist = vi.fn(async () => true);
    await keepStorage({ persisted: async () => true, persist });
    expect(persist).not.toHaveBeenCalled();
    await keepStorage({ persisted: async () => false, persist });
    expect(persist).toHaveBeenCalledOnce();
    await expect(keepStorage(undefined)).resolves.toBeUndefined();
  });
});

describe("DEV-5: one download at a time", () => {
  it("runs once more after the current run when called meanwhile, and shares that run", async () => {
    const finish: Array<() => void> = [];
    let runs = 0;
    const sync = oneAtATime(
      () =>
        new Promise<number>((resolve) => {
          runs++;
          finish.push(() => resolve(runs));
        }),
    );
    const first = sync();
    const second = sync();
    const third = sync();
    expect(runs).toBe(1);
    expect(second).toBe(third);
    finish[0]?.();
    expect(await first).toBe(1);
    await vi.waitFor(() => expect(runs).toBe(2));
    finish[1]?.();
    expect(await second).toBe(2);
  });

  it("runs again after a failed run", async () => {
    let calls = 0;
    const sync = oneAtATime(async () => {
      calls++;
      if (calls === 1) throw new Error("offline");
      return 1;
    });
    const failing = sync();
    const next = sync();
    await expect(failing).rejects.toThrow("offline");
    expect(await next).toBe(1);
  });
});
