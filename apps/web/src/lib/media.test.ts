import { createScheduler, RATINGS, rateAndRecord } from "@notablia/scheduler";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { closeDeviceDb, deviceDb, SOURCE_DEFAULTS, skillId } from "./db";
import { claimDeviceFor, clearAccountData, recordMarks, recordReview } from "./device-data";
import {
  downloadMedia,
  FILES_PER_REQUEST,
  hasNoRoom,
  type MediaAnswer,
  readMediaAnswer,
  sourceFiles,
} from "./media";
import { deleteFiles, readFile, storedFiles } from "./media-files";

const now = new Date("2026-12-06T10:00:00Z");
const clock = () => now;
const scheduler = await createScheduler();

/** The hash of a source's sound number `n`; no real one, but formed like one. */
const hash = (feedId: string, n: number) =>
  `${feedId.charCodeAt(0).toString(16)}${n.toString(16)}`.padStart(64, "0");

/** A list whose words all have a sound. */
async function addList(feedId: string, words: number, addedAt = now) {
  await deviceDb().sources.put({
    feedId,
    url: null,
    origin: "repository",
    versionId: `${feedId}-v1`,
    title: feedId,
    author: null,
    homepage: null,
    description: null,
    license: null,
    credits: null,
    itemCount: words,
    addedAt,
    ...SOURCE_DEFAULTS,
  });
  await deviceDb().items.bulkPut(
    Array.from({ length: words }, (_, n) => ({
      feedId,
      itemId: `w${n}`,
      position: n,
      revision: `sha256:${n}`,
      kind: "vocab",
      policy: "memorize",
      content: {
        word: `word ${n}`,
        translation: `Wort ${n}`,
        language: "en",
        translationLanguage: "de",
        sound: { src: `media/${hash(feedId, n)}`, sha256: hash(feedId, n) },
      },
      url: null,
    })),
  );
}

async function rate(feedId: string, n: number, skill: string, rating: number, at = now) {
  const { event, card } = rateAndRecord(scheduler, {
    skillId: skillId(feedId, `w${n}`, skill),
    revision: "sha256:r",
    card: undefined,
    rating: rating as typeof RATINGS.good,
    shownAt: at,
    ratedAt: at,
    utcOffset: 60,
  });
  await recordReview(event, card);
}

const file = (sha256: string) => ({ sha256, type: "audio/mpeg", bytes: new ArrayBuffer(3) });

/** A source function that gives every file but `missing`, and at most `fits` at once. */
function server({ missing = [] as string[], fits = FILES_PER_REQUEST } = {}) {
  const asked: string[][] = [];
  const load = async (hashes: readonly string[]): Promise<MediaAnswer> => {
    asked.push([...hashes]);
    const given = hashes.filter((sha256) => !missing.includes(sha256)).slice(0, fits);
    return { files: given.map(file), missing: hashes.filter((h) => missing.includes(h)) };
  };
  return { load, asked };
}

/** The sounds the app knows to be here, which are those whose files are. */
async function stored() {
  const known = await deviceDb().media.toCollection().primaryKeys();
  expect((await storedFiles()).sort()).toEqual([...known].sort());
  return known;
}
const free = () => false;
const mobile = () => true;

beforeEach(() => clearAccountData());

describe("MEDIA-14: which sounds come first", () => {
  it("are those of due words, half-learned words and the next 100 new ones; the rest follow in feed order", async () => {
    await addList("b", 150, new Date("2026-12-02T00:00:00Z"));
    await addList("a", 150, new Date("2026-12-01T00:00:00Z"));
    // Known both ways, and far from due: with the rest.
    await rate("a", 0, "understand", RATINGS.easy);
    await rate("a", 0, "produce", RATINGS.easy);
    // One direction left to learn.
    await rate("a", 140, "understand", RATINGS.easy);
    // Due within minutes.
    await rate("b", 149, "understand", RATINGS.again);
    await rate("b", 149, "produce", RATINGS.again);

    const { load, asked } = server();
    await downloadMedia(deviceDb(), clock, load, free);
    const [first = [], ...rest] = asked;
    expect(first).toHaveLength(102);
    expect(first.slice(0, 2).sort()).toEqual([hash("a", 140), hash("b", 149)].sort());
    // Two sources take turns, as their new items do (SCH-6).
    expect(first.slice(2, 5)).toEqual([hash("a", 1), hash("b", 0), hash("a", 2)]);
    expect(rest.flat()[0]).toBe(hash("a", 0));
    expect(rest.flat()).toHaveLength(198);
    expect(await stored()).toHaveLength(300);
  });

  it("aren't those of marked words, new or due, which come with the rest (SCH-26)", async () => {
    await addList("a", 110);
    await rate("a", 100, "understand", RATINGS.again);
    for (const n of [0, 1, 100]) {
      const skills = ["understand", "produce"].map((skill) => skillId("a", `w${n}`, skill));
      await recordMarks([{ skills: skills, revision: "sha256:r" }], "mark", now);
    }
    const { load, asked } = server();
    await downloadMedia(deviceDb(), clock, load, mobile);
    const soon = asked.flat();
    expect(soon).toHaveLength(100);
    expect(soon[0]).toBe(hash("a", 2));
    for (const n of [0, 1, 100]) expect(soon).not.toContain(hash("a", n));
    await downloadMedia(deviceDb(), clock, load, free);
    expect(await stored()).toHaveLength(110);
  });

  it("are also the clips of today's quotes (QUO-11)", async () => {
    await addList("a", 300, new Date("2026-12-01T00:00:00Z"));
    const quotes = Array.from({ length: 10 }, (_, n) => ({
      itemId: `q${n}`,
      sha256: `c${n}`.padEnd(64, "0"),
    }));
    await deviceDb().items.bulkPut(
      quotes.map(({ itemId, sha256 }, n) => ({
        feedId: "a",
        itemId,
        position: 1000 + n,
        revision: "sha256:q",
        kind: "quote",
        policy: "resurface",
        content: {
          text: "Text.",
          work: { type: "podcast", title: "Episode" },
          clip: { src: `media/${sha256}`, sha256 },
        },
        url: null,
      })),
    );
    const { load, asked } = server();
    await downloadMedia(deviceDb(), clock, load, free);
    const clips = quotes.map(({ sha256 }) => sha256);
    const [first = []] = asked;
    // As many as come back each day (RES-1), and before the new words.
    expect(first).toHaveLength(103);
    expect(first.slice(0, 3).every((sha256) => clips.includes(sha256))).toBe(true);
    expect(await stored()).toHaveLength(310);
  });

  it("give each source its turn, also one that is half learned (SCH-6)", async () => {
    await addList("a", 300, new Date("2026-12-01T00:00:00Z"));
    await addList("b", 150, new Date("2026-12-02T00:00:00Z"));
    const longAgo = new Date("2026-06-01T10:00:00Z");
    const learned = Array.from({ length: 200 }, (_, n) => n);
    for (const n of learned) {
      await rate("a", n, "understand", RATINGS.easy, longAgo);
      await rate("a", n, "produce", RATINGS.easy, longAgo);
    }
    // Learned long ago, but not due yet.
    await deviceDb()
      .cards.toCollection()
      .modify((card) => {
        card.dueAt = new Date("2027-06-01T10:00:00Z");
      });
    const { load, asked } = server();
    await downloadMedia(deviceDb(), clock, load, free);
    expect(asked[0]?.slice(0, 4)).toEqual([
      hash("a", 200),
      hash("b", 0),
      hash("a", 201),
      hash("b", 1),
    ]);
  });

  it("are all a mobile connection loads, in small answers, and Wi-Fi goes on with the rest", async () => {
    await addList("a", 250);
    const { load, asked } = server();
    await downloadMedia(deviceDb(), clock, load, mobile);
    await downloadMedia(deviceDb(), clock, load, mobile);
    expect(asked.map((hashes) => hashes.length)).toEqual([25, 25, 25, 25]);
    await downloadMedia(deviceDb(), clock, load, free);
    expect(await stored()).toHaveLength(250);
  });

  it("stop with the current answer when the phone leaves the Wi-Fi", async () => {
    await addList("a", 700);
    const { load, asked } = server();
    // Over Wi-Fi the first group and one more answer.
    const saves = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(false);
    await downloadMedia(deviceDb(), clock, load, saves.mockReturnValue(true));
    expect(asked.map((hashes) => hashes.length)).toEqual([100, 200]);
  });

  it("come first for a source added during a long download", async () => {
    await addList("a", 700, new Date("2026-12-01T00:00:00Z"));
    const { load, asked } = server();
    await downloadMedia(
      deviceDb(),
      clock,
      async (hashes) => {
        if (asked.length === 1) await addList("b", 10, new Date("2026-12-02T00:00:00Z"));
        return load(hashes);
      },
      free,
    );
    expect(asked[2]).toContain(hash("b", 0));
    expect(asked.map((hashes) => hashes.length).reduce((a, b) => a + b)).toBe(710);
  });
});

describe("MEDIA-14: pictures and lessons", () => {
  const picture = (n: number) => `c${n.toString(16)}`.padStart(64, "0");
  const image = (n: number) => ({ src: "x", sha256: picture(n), alt: "A picture." });

  /** A course of `lessons`, each with a picture in its text and a concept with one. */
  async function addCourse(lessons: number) {
    await addList("c", 0, new Date("2026-12-03T00:00:00Z"));
    const row = { feedId: "c", revision: "sha256:c", url: null };
    await deviceDb().items.bulkPut(
      Array.from({ length: lessons }, (_, n) => [
        {
          ...row,
          itemId: `lesson-${n}`,
          position: 2 * n,
          kind: "lesson",
          policy: "study",
          content: {
            title: `Lesson ${n}`,
            steps: [
              { type: "text", body: "Look.", image: image(2 * n) },
              { type: "practice", item: `print-${n}` },
            ],
          },
        },
        {
          ...row,
          itemId: `print-${n}`,
          position: 2 * n + 1,
          kind: "concept",
          policy: "memorize",
          content: { term: `Print ${n}`, body: "A copy.", image: image(2 * n + 1) },
        },
      ]).flat(),
    );
  }

  it("loads a course's next lesson with what it practises, and nothing of later ones, on a mobile connection", async () => {
    await addList("a", 200);
    await addCourse(3);
    const { load, asked } = server();
    await downloadMedia(deviceDb(), clock, load, mobile);
    expect(asked[0]?.slice(0, 2)).toEqual([picture(0), picture(1)]);
    expect(asked.flat()).toHaveLength(102);
    expect(asked.flat()).not.toContain(picture(2));

    // Once the first lesson is finished, the second one is next.
    await deviceDb().studyEvents.add({
      id: "00000000-0000-7000-8000-000000000001",
      skillId: skillId("c", "lesson-0", "study"),
      revision: "sha256:c",
      studiedAt: now,
      utcOffset: 0,
      unsaved: 1,
    });
    await downloadMedia(deviceDb(), clock, load, mobile);
    expect(await stored()).toEqual(expect.arrayContaining([picture(2), picture(3)]));
    expect(await stored()).not.toContain(picture(4));
  });

  it("loads and counts a word's picture with its sound, and deletes both with the word", async () => {
    await addList("a", 2);
    await deviceDb()
      .items.filter(({ itemId }) => itemId === "w0")
      .modify((item) => {
        item.content = { ...item.content, image: { src: "x", sha256: picture(9) } };
      });
    expect(await sourceFiles("a")).toEqual({
      sounds: [hash("a", 0), hash("a", 1)],
      pictures: [picture(9)],
    });
    const { load, asked } = server();
    await downloadMedia(deviceDb(), clock, load, free);
    expect(asked).toEqual([[hash("a", 0), picture(9), hash("a", 1)]]);
    await deviceDb()
      .items.filter(({ itemId }) => itemId === "w0")
      .delete();
    await downloadMedia(deviceDb(), clock, load, free);
    expect(await stored()).toEqual([hash("a", 1)]);
  });
});

describe("MEDIA-10: the device's sounds", () => {
  it("ask again for what didn't fit, once for what is missing, and never for what is here", async () => {
    await addList("a", 5);
    const { load, asked } = server({ missing: [hash("a", 1)], fits: 2 });
    await downloadMedia(deviceDb(), clock, load, free);
    expect(asked.map((hashes) => hashes.length)).toEqual([5, 2]);
    expect(await stored()).toHaveLength(4);
    await downloadMedia(deviceDb(), clock, load, free);
    expect(asked.at(-1)).toEqual([hash("a", 1)]);
  });

  it("stay when an answer fails, and the next run goes on", async () => {
    await addList("a", 250);
    const { load } = server();
    const failing = vi.fn(load).mockImplementationOnce(load);
    failing.mockRejectedValueOnce(new Error("offline"));
    await expect(downloadMedia(deviceDb(), clock, failing, free)).rejects.toThrow("offline");
    expect(await stored()).toHaveLength(100);
    await downloadMedia(deviceDb(), clock, load, free);
    expect(await stored()).toHaveLength(250);
  });

  it("aren't asked for or counted for a feed with an address, whose files notablia doesn't have (UP-6)", async () => {
    await addList("a", 1);
    expect(await sourceFiles("a")).toEqual({ sounds: [hash("a", 0)], pictures: [] });
    await deviceDb().sources.update("a", { url: "https://example.com/learn.json", origin: null });
    const { load, asked } = server();
    await downloadMedia(deviceDb(), clock, load, free);
    expect(asked).toEqual([]);
    expect(await sourceFiles("a")).toEqual({ sounds: [], pictures: [] });
  });

  it("don't come back after a sign-out during a download (ACC-10)", async () => {
    await claimDeviceFor({ id: "u1", name: "", email: "" });
    await addList("a", 2);
    const { load } = server();
    await downloadMedia(
      deviceDb(),
      clock,
      async (hashes) => {
        await clearAccountData();
        return load(hashes);
      },
      free,
    );
    expect(await stored()).toEqual([]);
  });

  it("don't stay after a sign-out while they are being stored (ACC-10)", async () => {
    await claimDeviceFor({ id: "u1", name: "", email: "" });
    await addList("a", 2);
    const cache = await caches.open("notablia-media");
    const put = cache.put.bind(cache);
    vi.spyOn(cache, "put").mockImplementation(async (...file) => {
      localStorage.clear();
      return put(...file);
    });
    await downloadMedia(deviceDb(), clock, server().load, free);
    expect(await stored()).toEqual([]);
  });

  it("keep their type and bytes", async () => {
    await addList("a", 1);
    const bytes = new Uint8Array([1, 2, 3]).buffer;
    await downloadMedia(
      deviceDb(),
      clock,
      async ([sha256 = ""]) => ({ files: [{ sha256, type: "audio/ogg", bytes }], missing: [] }),
      free,
    );
    const blob = await readFile(hash("a", 0));
    expect(blob?.type).toBe("audio/ogg");
    expect(blob?.size).toBe(3);
  });

  it("come again when the browser lost their files, but not when only the database forgot them", async () => {
    await addList("a", 3);
    const { load, asked } = server();
    await downloadMedia(deviceDb(), clock, load, free);
    await deleteFiles([hash("a", 1)]);
    await deviceDb().media.delete(hash("a", 2));
    await downloadMedia(deviceDb(), clock, load, free);
    expect(asked).toHaveLength(2);
    expect(asked[1]).toEqual([hash("a", 1)]);
    expect(await stored()).toHaveLength(3);
  });
});

describe("MEDIA-15: a device without room", () => {
  /** Lets `room` more files fit onto the device. */
  async function limit(room: number) {
    const cache = await caches.open("notablia-media");
    const put = cache.put.bind(cache);
    let left = room;
    return vi.spyOn(cache, "put").mockImplementation(async (...file) => {
      if (left-- <= 0) throw new DOMException("", "QuotaExceededError");
      return put(...file);
    });
  }

  it("keeps the sounds that fit, and asks for no more until the next start", async () => {
    await addList("a", 500);
    const { load, asked } = server();
    const full = await limit(130);
    expect(hasNoRoom()).toBe(false);
    await downloadMedia(deviceDb(), clock, load, free);
    expect(asked.map((hashes) => hashes.length)).toEqual([100, 200]);
    expect(await stored()).toHaveLength(130);
    expect(hasNoRoom()).toBe(true);
    await downloadMedia(deviceDb(), clock, load, free);
    expect(asked).toHaveLength(2);
    // Also when the full disk made the browser close the database.
    const before = deviceDb();
    before.close();
    before.on.close.fire(new Event("close"));
    expect(deviceDb()).not.toBe(before);
    await downloadMedia(deviceDb(), clock, load, free);
    expect(asked).toHaveLength(2);
    expect(hasNoRoom()).toBe(true);

    // The next start, with room again.
    closeDeviceDb();
    full.mockRestore();
    expect(hasNoRoom()).toBe(false);
    await downloadMedia(deviceDb(), clock, load, free);
    expect(await stored()).toHaveLength(500);
  });

  it("still deletes sounds nothing uses any more (MEDIA-11)", async () => {
    await addList("a", 3);
    await limit(2);
    await downloadMedia(deviceDb(), clock, server().load, free);
    expect(await stored()).toHaveLength(2);
    await deviceDb().items.clear();
    await downloadMedia(deviceDb(), clock, server().load, free);
    expect(await stored()).toEqual([]);
  });
});

describe("ACC-10: a sign-out in another tab", () => {
  it("stops the download before the answer on its way is stored", async () => {
    await claimDeviceFor({ id: "u1", name: "", email: "" });
    await addList("a", 2);
    const { load } = server();
    // The other tab forgets the account; this one's connection still works.
    await downloadMedia(
      deviceDb(),
      clock,
      (hashes) => {
        localStorage.clear();
        return load(hashes);
      },
      free,
    );
    expect(await stored()).toEqual([]);
  });
});

describe("MEDIA-11: sounds no accepted version uses", () => {
  it("are deleted, and those another source uses stay", async () => {
    await addList("a", 2);
    await addList("b", 1);
    const { load } = server();
    await deviceDb()
      .items.where("feedId")
      .equals("b")
      .modify((item) => {
        item.content.sound = { src: `media/${hash("a", 0)}`, sha256: hash("a", 0) };
      });
    await downloadMedia(deviceDb(), clock, load, free);
    expect(await stored()).toHaveLength(2);
    await deviceDb().items.where("feedId").equals("a").delete();
    await deviceDb().sources.delete("a");
    await downloadMedia(deviceDb(), clock, load, free);
    expect(await stored()).toEqual([hash("a", 0)]);
  });
});

describe("MEDIA-9: an answer with files", () => {
  /** An answer as the source function writes it (packages/sources, serve-media.ts). */
  function answer(header: object, content: number[]) {
    const json = new TextEncoder().encode(JSON.stringify(header));
    const bytes = new Uint8Array(4 + json.length + content.length);
    new DataView(bytes.buffer).setUint32(0, json.length);
    bytes.set(json, 4);
    bytes.set(content, 4 + json.length);
    return bytes.buffer;
  }
  const files = [
    { sha256: "a", type: "audio/mpeg", bytes: 2 },
    { sha256: "b", type: "audio/webm", bytes: 1 },
  ];

  it("is taken apart into its files", () => {
    const read = readMediaAnswer(answer({ files, missing: ["c"] }, [1, 2, 3]));
    expect(read.missing).toEqual(["c"]);
    expect(read.files.map(({ type, bytes }) => [type, ...new Uint8Array(bytes)])).toEqual([
      ["audio/mpeg", 1, 2],
      ["audio/webm", 3],
    ]);
  });

  it("is refused when it was cut short", () => {
    expect(() => readMediaAnswer(answer({ files, missing: [] }, [1, 2]))).toThrow("incomplete");
  });
});
