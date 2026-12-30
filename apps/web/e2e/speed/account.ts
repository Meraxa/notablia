import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { SESSION_STORAGE_KEY } from "../../src/lib/device-data";

/** The made-up backend address of the measured build. */
export const BACKEND = "https://backend.test";

/** Where the measured build is served, and the one in `SPEED_BUILD` to compare it with. */
export const BUILDS = {
  this: "http://localhost:4175",
  other: process.env.SPEED_BUILD ? "http://localhost:4176" : null,
};

/** The amounts of DEV-16. */
export const WORDS = 6250;
/** The words with a rating; the rest are new. */
export const LEARNED = WORDS - 50;
export const EVENTS = 50_000;
/** Every word was started over once before it was learned, half of them after a mark. */
export const RESETS = 2 * WORDS;
/** The words marked now, in both directions. */
const MARKED = 2_500;
export const MARKS = 2 * WORDS + MARKED;

export const SPEED_SOURCE = "English vocabulary";

/** Shared local media; the list must open without reading either file. */
const silent = Buffer.alloc(46);
silent.write("RIFF", 0);
silent.writeUInt32LE(38, 4);
silent.write("WAVEfmt ", 8);
silent.writeUInt32LE(16, 16);
silent.writeUInt16LE(1, 20);
silent.writeUInt16LE(1, 22);
silent.writeUInt32LE(8000, 24);
silent.writeUInt32LE(16000, 28);
silent.writeUInt16LE(2, 32);
silent.writeUInt16LE(16, 34);
silent.write("data", 36);
silent.writeUInt32LE(2, 40);
const picture = readFileSync(
  new URL("../../src/components/picture.sample-word.webp", import.meta.url),
);
const file = (bytes: Buffer, type: string) => ({
  sha256: createHash("sha256").update(bytes).digest("hex"),
  data: bytes.toString("base64"),
  type,
});
const soundFile = file(silent, "audio/wav");
const pictureFile = file(picture, "image/webp");

export async function keepBrowseMedia(page: Page) {
  await page.evaluate(
    async (files) => {
      const cache = await caches.open("notablia-media");
      for (const { sha256, data, type } of files) {
        const bytes = Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
        await cache.put(
          `/media/${sha256}`,
          new Response(bytes, { headers: { "content-type": type } }),
        );
      }
      await new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("notablia");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const transaction = db.transaction("media", "readwrite");
          transaction.oncomplete = () => {
            db.close();
            resolve();
          };
          transaction.onerror = () => {
            db.close();
            reject(transaction.error);
          };
          const media = transaction.objectStore("media");
          for (const { sha256 } of files) media.put({ sha256 });
        };
      });
    },
    [soundFile, pictureFile],
  );
}

declare global {
  interface Window {
    /** When the made-up account was ready, by `performance.now()`. */
    accountReady: number;
  }
}

/**
 * Signs the page in to a made-up account: a list of words, both directions
 * reviewed over two years, a few words new or known in one direction only.
 * The page answers the app's requests itself, so no time goes to a network.
 */
export async function serveAccount(page: Page, browseMedia = false): Promise<void> {
  await page.addInitScript(
    ({ backend, sessionKey, words, learned, events, marked, title, media }) => {
      const DAY = 24 * 60 * 60_000;
      const FEED = "11111111-1111-4111-8111-111111111111";
      const VERSION = "22222222-2222-4222-8222-222222222222";
      const REVISION = `sha256:${"a".repeat(64)}`;
      const user = { id: "speed", name: "Speed", email: "speed@example.com" };
      const PAGE = 1000;
      /** Pages of the account's items and events, as JSON made in advance. */
      const pages = { items: [] as string[], events: [] as string[] };

      function makeItems() {
        const items = Array.from({ length: words }, (_, i) => ({
          item_id: `word-${i}`,
          position: i,
          revision: REVISION,
          url: null,
          policy: "memorize",
          item_revisions: {
            kind: "vocab",
            content: {
              word: `board game ${i}`,
              translation: `Brettspiel ${i}`,
              language: "en",
              translationLanguage: "de",
              example: `Do you know the example number ${i} of this board game?`,
              exampleTranslation: `Kennst du das Beispiel Nummer ${i} zu diesem Brettspiel?`,
              ...(media && { sound: { sha256: media.sound }, image: { sha256: media.picture } }),
            },
          },
        }));
        for (let i = 0; i < items.length; i += PAGE) {
          pages.items.push(JSON.stringify(items.slice(i, i + PAGE)));
        }
      }

      function makeEvents() {
        // 50 words are new, and 50 are known in one direction only.
        const skills = Array.from({ length: learned }, (_, i) =>
          i < learned - 50
            ? [`word-${i}/understand`, `word-${i}/produce`]
            : [`word-${i}/understand`],
        ).flat();
        const now = Date.now();
        // Each skill comes back after 10 minutes, 3 days and 20 days, some
        // once more, and 200 events are this day's: a busy one.
        const after = [0, 10 * 60_000, 3 * DAY, 20 * DAY];
        const all = skills.flatMap((skill, i) => {
          const first = now - 730 * DAY + (i / skills.length) * 700 * DAY;
          return after.map((ms) => ({ skill, at: first + ms }));
        });
        for (let i = 0; all.length < events; i++) {
          const at = i < 200 ? now - i * 1000 : now - 2 * DAY - i * 1000;
          all.push({ skill: skills[i * 7] ?? "", at });
        }
        all.sort((a, b) => a.at - b.at);
        const both = Array.from({ length: words }, (_, i) => [
          `word-${i}/understand`,
          `word-${i}/produce`,
        ]).flat();
        const half = both.slice(0, words);
        const before = [
          { kind: "mark", skills: half },
          { kind: "unmark", skills: half },
          { kind: "reset", skills: both },
        ].flatMap(({ kind, skills }, day) =>
          skills.map((skill, i) => ({ kind, skill, at: now - (734 - day) * DAY + i })),
        );
        const ratings = all.map((rating) => ({ kind: "review", ...rating }));
        const records = [...before, ...ratings].map(({ kind, skill, at }, i) => {
          const time = new Date(at).toISOString();
          return {
            number: i + 1,
            id: `01900000-0000-7000-8000-${i.toString(16).padStart(12, "0")}`,
            kind,
            skill_id: `${FEED}/${skill}`,
            revision: REVISION,
            rating: kind === "review" ? (i % 9 === 0 ? 1 : 3) : null,
            feedback: null,
            shown_at: time,
            answered_at: time,
            utc_offset: 60,
          };
        });
        const markedAt = new Date(now - DAY).toISOString();
        for (let i = 0; i < marked; i++) {
          const index = records.length;
          records.push({
            number: index + 1,
            id: `01900000-0000-7000-8000-${index.toString(16).padStart(12, "0")}`,
            kind: "mark",
            skill_id: `${FEED}/word-${Math.floor(i / 2)}/${i % 2 === 0 ? "understand" : "produce"}`,
            revision: REVISION,
            rating: null,
            feedback: null,
            shown_at: markedAt,
            answered_at: markedAt,
            utc_offset: 60,
          });
        }
        for (let i = 0; i < records.length; i += PAGE) {
          pages.events.push(JSON.stringify(records.slice(i, i + PAGE)));
        }
      }

      const version = {
        title,
        author: null,
        homepage: null,
        description: null,
        license: null,
        credits: null,
        item_count: words,
        skipped_count: 0,
      };
      const subscription = {
        feed_id: FEED,
        accepted_version_id: VERSION,
        created_at: "2024-12-01T08:00:00Z",
        auto_update: true,
        paused_until: null,
        updated_at: null,
        updated_new: null,
        updated_changed: null,
        updated_removed: null,
        feeds: {
          url: null,
          origin: "repository",
          newest_version_id: VERSION,
          fetched_at: "2024-12-01T08:00:00Z",
          fetch_error: null,
          failing_since: null,
          newest: version,
        },
        feed_versions: version,
      };

      function answer(url: URL): string {
        if (url.pathname === "/auth/get-session") {
          const expiresAt = new Date(Date.now() + 365 * DAY).toISOString();
          return JSON.stringify({
            session: { id: "s", token: "t", userId: "speed", expiresAt },
            user,
          });
        }
        if (url.pathname === "/auth/token") {
          const claims = btoa(JSON.stringify({ sub: "speed", exp: Date.now() / 1000 + 9000 }));
          return JSON.stringify({ token: `e30.${claims}.signature` });
        }
        if (url.pathname === "/rest/subscriptions") return JSON.stringify([subscription]);
        if (url.pathname === "/rest/feed_version_items") {
          return pages.items[Number(url.searchParams.get("offset") ?? 0) / PAGE] ?? "[]";
        }
        if (url.pathname === "/rest/learning_events") {
          const after = Number(url.searchParams.get("number")?.replace("gt.", ""));
          return pages.events[after / PAGE] ?? "[]";
        }
        // The health check, settings and saved events.
        return "[]";
      }

      const real = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const url = new URL(input instanceof Request ? input.url : String(input), location.href);
        if (url.origin !== backend) {
          return url.pathname === "/check"
            ? new Response(null, { status: 204 })
            : real(input, init);
        }
        return new Response(answer(url), { headers: { "content-type": "application/json" } });
      };

      localStorage.setItem(
        sessionKey,
        JSON.stringify({
          "amplifygen3.session_token": {
            value: `${"s".repeat(32)}.${"s".repeat(43)}%3D`,
            expires: Date.now() + 365 * DAY,
          },
        }),
      );
      // Only a device that hasn't loaded the account needs its data.
      if (localStorage.getItem("notablia.account") === null) {
        makeItems();
        makeEvents();
      }
      window.accountReady = performance.now();
    },
    {
      backend: BACKEND,
      sessionKey: `${SESSION_STORAGE_KEY}:session`,
      words: WORDS,
      learned: LEARNED,
      events: EVENTS,
      marked: MARKED,
      title: SPEED_SOURCE,
      media: browseMedia ? { sound: soundFile.sha256, picture: pictureFile.sha256 } : null,
    },
  );
}
