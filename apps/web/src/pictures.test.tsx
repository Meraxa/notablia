// Where pictures show: on the cards of words and concepts, in lessons and in
// Search (docs/architecture/vocabulary.md, VOC-29, VOC-30, and media.md, MEDIA-10).
import { createScheduler, firstDirection, RATINGS, rateAndRecord } from "@notablia/scheduler";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deviceDb, SOURCE_DEFAULTS, skillId } from "./lib/db";
import { clearAccountData, recordReview } from "./lib/device-data";
import { deleteAllFiles, storeFiles } from "./lib/media-files";
import { eventsApi, markLoaded } from "./lib/sync";
import { messages } from "./messages/en";
import { Changes } from "./screens/changes";
import { SignedInApp } from "./signed-in-app";

const SHA = "a".repeat(64);
const ALT = "A huge wave over a boat.";
const image = { src: `media/${SHA}`, sha256: SHA, alt: ALT };
const m = messages.session;
/** When the browser has decoded a picture. */
let decoded: Promise<void>;

beforeEach(async () => {
  await clearAccountData();
  await deleteAllFiles();
  await markLoaded();
  vi.spyOn(eventsApi, "fetch").mockResolvedValue([]);
  vi.spyOn(eventsApi, "save").mockResolvedValue();
  history.replaceState(null, "");
  vi.stubGlobal(
    "URL",
    Object.assign(URL, { createObjectURL: () => "blob:picture", revokeObjectURL: () => {} }),
  );
  Object.defineProperties(HTMLImageElement.prototype, {
    decode: { value: () => decoded, configurable: true },
    naturalWidth: { get: () => 640, configurable: true },
    naturalHeight: { get: () => 480, configurable: true },
  });
  decoded = Promise.resolve();
});
afterEach(() => vi.unstubAllGlobals());

async function arrives() {
  await storeFiles([{ sha256: SHA, type: "image/webp", bytes: new ArrayBuffer(1) }]);
  await deviceDb().media.put({ sha256: SHA });
}

type Item = { itemId: string; kind: string; policy: string; content: Record<string, unknown> };

async function open(...items: Item[]) {
  await deviceDb().sources.put({
    feedId: "f",
    url: null,
    versionId: "v1",
    title: "Words",
    author: null,
    homepage: null,
    description: null,
    license: null,
    credits: null,
    itemCount: items.length,
    addedAt: new Date(),
    ...SOURCE_DEFAULTS,
    origin: "repository",
  });
  await deviceDb().items.bulkPut(
    items.map((item, position) => ({
      ...item,
      feedId: "f",
      position,
      revision: `sha256:${position}`,
      url: null,
    })),
  );
  render(
    <SignedInApp
      user={{ id: "u1", name: "You", email: "you@gmail.com" }}
      onSignOut={() => {}}
      onInstall={null}
    />,
  );
}

const learn = async () =>
  fireEvent.click(await screen.findByRole("button", { name: messages.home.startLearning }));
const reveal = () => fireEvent.click(screen.getByRole("button", { name: m.showAnswer }));
const shown = () => document.querySelector("img");
/** The size it has before its file is read, so that nothing moves (MEDIA-16). */
const size = () => [shown()?.getAttribute("width"), shown()?.getAttribute("height")].join("x");

/** The ID of a word that is first asked in this direction (VOC-2). */
function idFor(direction: string) {
  for (let n = 0; ; n++) if (firstDirection("f", `w${n}`) === direction) return `w${n}`;
}
const wave = (itemId: string): Item => ({
  itemId,
  kind: "vocab",
  policy: "memorize",
  content: {
    word: "wave",
    translation: "Welle",
    language: "en",
    translationLanguage: "de",
    image: { src: image.src, sha256: SHA },
  },
});
const print: Item = {
  itemId: "print",
  kind: "concept",
  policy: "memorize",
  content: { term: "The Great Wave", body: "A print by Hokusai.", image },
};

/** Whether the picture stands right above this text. */
function isAbove(text: string) {
  const picture = shown();
  const other = screen.getByText(text);
  return !!picture && !!(picture.compareDocumentPosition(other) & 4);
}

describe("VOC-29: a word's picture", () => {
  it("shows with the translation that asks, silent for screen readers", async () => {
    await arrives();
    await open(wave(idFor("produce")));
    await learn();
    await screen.findByRole("heading", { level: 1, name: "Welle" });
    expect(shown()?.getAttribute("alt")).toBe("");
    expect(isAbove("Welle")).toBe(true);
    expect(size()).toBe("256x192");
    reveal();
    expect(document.querySelectorAll("img")).toHaveLength(1);
  });

  it("never shows next to the word alone, only with the answer", async () => {
    await arrives();
    await open(wave(idFor("understand")));
    await learn();
    await screen.findByRole("heading", { level: 1, name: "wave" });
    expect(shown()).toBeNull();
    reveal();
    expect(isAbove("Welle")).toBe(true);
    expect(isAbove("wave")).toBe(false);
  });

  it("doesn't count towards the time to answer while it is read", async () => {
    await arrives();
    let read = () => {};
    decoded = new Promise((resolve) => {
      read = resolve;
    });
    await open(wave(idFor("produce")));
    await learn();
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(screen.queryByRole("heading", { level: 1, name: "Welle" })).toBeNull();
    const at = Date.now();
    read();
    await screen.findByRole("heading", { level: 1, name: "Welle" });
    reveal();
    fireEvent.click(
      await screen.findByRole("button", { name: new RegExp(`^${messages.session.ratings[3]}`) }),
    );
    await waitFor(async () => expect(await deviceDb().reviews.count()).toBe(1));
    const [review] = await deviceDb().reviews.toArray();
    expect(review?.shownAt.getTime()).toBeGreaterThanOrEqual(at);
  });

  it("isn't missed while it isn't on the device (MEDIA-10)", async () => {
    await open(wave(idFor("produce")));
    await learn();
    await screen.findByRole("heading", { level: 1, name: "Welle" });
    expect(shown()).toBeNull();
    expect(screen.getByRole("button", { name: m.showAnswer })).toBeDefined();
  });

  it("is smaller only while the word is typed (VOC-30)", async () => {
    await arrives();
    const itemId = idFor("produce");
    const skill = skillId("f", itemId, "produce");
    // Rated until the word is to be typed (VOC-6): this browser can't recognize speech.
    const scheduler = await createScheduler();
    let card: Parameters<typeof rateAndRecord>[1]["card"];
    const rate = async () => {
      const at = new Date(Date.now() - 86_400_000);
      const rated = rateAndRecord(scheduler, {
        skillId: skill,
        revision: "sha256:0",
        card,
        rating: RATINGS.good,
        shownAt: at,
        ratedAt: at,
        utcOffset: 0,
      });
      card = { ...rated.card, dueAt: at };
      await recordReview(rated.event, card);
    };
    await rate();
    await open(wave(itemId));
    const small = () => size() === "128x96";
    for (let tries = 0; tries < 20; tries++) {
      await learn();
      await screen.findByRole("heading", { level: 1, name: "Welle" });
      if (screen.queryByRole("textbox")) break;
      expect(small()).toBe(false);
      fireEvent.click(screen.getByRole("button", { name: m.endSession }));
      await screen.findByRole("button", { name: messages.home.startLearning });
      await rate();
    }
    expect(small()).toBe(true);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "wave" } });
    fireEvent.click(screen.getByRole("button", { name: messages.word.check }));
    await screen.findByText(messages.word.right);
    expect(small()).toBe(false);
  });
});

describe("a concept's picture", () => {
  it("comes with the explanation, above it, and with its description", async () => {
    await arrives();
    await open(print);
    await learn();
    await screen.findByRole("heading", { level: 1, name: "The Great Wave" });
    expect(shown()).toBeNull();
    reveal();
    expect(shown()?.getAttribute("alt")).toBe(ALT);
    expect(isAbove("A print by Hokusai.")).toBe(true);
  });

  it("has its description in its place until it is on the device (MEDIA-10)", async () => {
    await open(print);
    await learn();
    await screen.findByRole("heading", { level: 1, name: "The Great Wave" });
    expect(screen.queryByText(ALT)).toBeNull();
    reveal();
    expect(screen.getByText(ALT)).toBeDefined();
    expect(shown()).toBeNull();
  });

  it("appears in an opened search result once it arrives", async () => {
    await open(print);
    fireEvent.focus(await screen.findByRole("searchbox", { name: messages.search.field }));
    fireEvent.change(await screen.findByRole("searchbox"), { target: { value: "wave" } });
    fireEvent.click(await screen.findByRole("radio", { name: /^The Great Wave/ }));
    await screen.findByText(ALT);
    await arrives();
    await waitFor(() => expect(shown()?.getAttribute("alt")).toBe(ALT));
    expect(screen.queryByText(ALT)).toBeNull();
  });

  it("is on an item opened from its source's list, not on its row (SRC-29, SRC-36)", async () => {
    await arrives();
    await open(print);
    const library = await screen.findByRole("region", { name: messages.home.sections.library });
    fireEvent.click(within(library).getByRole("button", { name: /Words/ }));
    const row = await screen.findByRole("button", { name: /^The Great Wave/ });
    expect(row.querySelector("img")).toBeNull();
    fireEvent.click(row);
    await screen.findByText("A print by Hokusai.");
    await waitFor(() => expect(shown()?.getAttribute("alt")).toBe(ALT));
  });
});

describe("a lesson's picture (CRS-7)", () => {
  const lesson: Item = {
    itemId: "lessons/wave",
    kind: "lesson",
    policy: "study",
    content: {
      title: "The wave",
      steps: [
        { type: "text", body: "Look at the wave.", image },
        { type: "text", body: "Without a picture." },
        { type: "practice", item: "print" },
      ],
    },
  };
  const next = () =>
    fireEvent.click(screen.getByRole("button", { name: messages.lesson.continue }));

  it("stands above the step's text, and with the concept it practises", async () => {
    await arrives();
    await open(lesson, print);
    fireEvent.click(await screen.findByRole("button", { name: messages.lessons.start }));
    await screen.findByText("Look at the wave.");
    expect(shown()?.getAttribute("alt")).toBe(ALT);
    expect(isAbove("Look at the wave.")).toBe(true);
    next();
    await screen.findByText("Without a picture.");
    expect(shown()).toBeNull();
    next();
    fireEvent.click(await screen.findByRole("button", { name: m.showAnswer }));
    expect(isAbove("A print by Hokusai.")).toBe(true);
  });

  it("has its description in its place until it is on the device (MEDIA-10)", async () => {
    await open(lesson, print);
    fireEvent.click(await screen.findByRole("button", { name: messages.lessons.start }));
    await screen.findByText(ALT);
    expect(screen.getByText("Look at the wave.")).toBeDefined();
  });
});

describe("UPD-22: the pictures of new items in the changes view", () => {
  it("show by their descriptions, in concepts and in lessons", () => {
    const source = "Prints";
    const described = { sha256: SHA, alt: ALT };
    const texts = [{ body: "Look at the wave.", image: described }];
    render(
      <Changes
        title={source}
        state={{
          kind: "ready",
          changes: {
            feedId: "f",
            fromVersionId: "v1",
            toVersionId: "v2",
            added: [
              {
                itemId: "print",
                headline: "The Great Wave",
                content: {
                  kind: "concept",
                  body: "A print by Hokusai.",
                  image: described,
                  accept: [],
                },
              },
              {
                itemId: "lesson",
                headline: "The wave",
                content: { kind: "lesson", unit: null, texts },
              },
            ],
            changed: [],
            removed: [],
          },
        }}
        startOver={new Set()}
        onStartOverChange={() => {}}
        offline={false}
        updating={false}
        error={null}
        onBack={() => {}}
        onUpdate={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "The Great Wave" }));
    expect(screen.getByText(ALT)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "The wave" }));
    expect(screen.getByText(messages.changes.stepImage(ALT))).toBeDefined();
    expect(screen.getByText("Look at the wave.")).toBeDefined();
  });
});
