// A word with a recording and a picture in a production build: its private
// repository uploads both, the device downloads them, and the user hears and
// sees them offline, under the policy of a real build (docs/architecture/media.md and vocabulary.md,
// "How the rules are checked").
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { revision } from "@notablia/feed";
import {
  createScheduler,
  RATINGS,
  rateAndRecord,
  uuidv7,
  wayToPractise,
} from "@notablia/scheduler";
import { expect, type Page, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { testUser } from "../client";
import { signInBuild } from "./sign-in";

const SOURCES = "http://localhost:3002";
const WORD = "board game";

/** Half a second of a tone as WebM Opus, which every Chromium plays. */
async function recordTone(page: Page): Promise<Uint8Array> {
  const bytes = await page.evaluate(async () => {
    const context = new AudioContext();
    const oscillator = context.createOscillator();
    const output = context.createMediaStreamDestination();
    oscillator.connect(output);
    oscillator.start();
    const recorder = new MediaRecorder(output.stream, { mimeType: "audio/webm;codecs=opus" });
    const parts: Blob[] = [];
    recorder.ondataavailable = ({ data }) => parts.push(data);
    const stopped = new Promise((resolve) => {
      recorder.onstop = resolve;
    });
    recorder.start();
    await new Promise((resolve) => setTimeout(resolve, 500));
    recorder.stop();
    await stopped;
    return [...new Uint8Array(await new Blob(parts).arrayBuffer())];
  });
  return new Uint8Array(bytes);
}

/** A picture of 320 by 240 pixels as WebP. */
async function drawPicture(page: Page): Promise<Uint8Array> {
  const bytes = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(320, 240);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no canvas");
    context.fillStyle = "teal";
    context.fillRect(0, 0, 320, 240);
    const blob = await canvas.convertToBlob({ type: "image/webp" });
    return [...new Uint8Array(await blob.arrayBuffer())];
  });
  return new Uint8Array(bytes);
}

const DAY = 24 * 60 * 60_000;

/**
 * Reviews after which the word, asked from English, was due yesterday and is
 * to be heard (VOC-6). How many that takes follows from the source's ID.
 */
async function reviewsBefore(feedId: string, itemRevision: string) {
  const skillId = `${feedId}/board-game/understand`;
  let count = 1;
  while (wayToPractise(skillId, count, ["flip", "listen"]) !== "listen") count++;
  const scheduler = await createScheduler();
  // Each review comes when the card is due; then all move back together.
  const times: number[] = [];
  let card: ReturnType<typeof rateAndRecord>["card"] | undefined;
  let at = new Date();
  for (let review = 0; review < count; review++) {
    times.push(at.getTime());
    card = rateAndRecord(scheduler, {
      skillId,
      revision: itemRevision,
      card,
      rating: RATINGS.good,
      shownAt: at,
      ratedAt: at,
      utcOffset: 0,
    }).card;
    at = card.dueAt;
  }
  const back = Date.now() - DAY - at.getTime();
  return times.map((time) => {
    const answered = new Date(time + back);
    return {
      id: uuidv7(answered),
      kind: "review",
      skill_id: skillId,
      revision: itemRevision,
      rating: RATINGS.good,
      feedback: null,
      shown_at: new Date(answered.getTime() - 8000).toISOString(),
      answered_at: answered.toISOString(),
      utc_offset: 0,
    };
  });
}

/** Uploads a list of one word with its files, as its repository does (UP-3), and reviews of it. */
async function upload(recording: Uint8Array, picture: Uint8Array) {
  const user = createClient("http://localhost:3001", "hpk_v1.local", {
    auth: { authMode: "token" },
  });
  const { error } = await user.auth.signIn.email(testUser("E2E_SOUNDS"));
  if (error) throw new Error(error.message);
  const { data: token } = await user.rpc("create_access_token", {
    p_name: "Repository",
    p_days: 30,
  });
  const send = async (method: string, path: string, body?: Uint8Array) => {
    const response = await fetch(`${SOURCES}/upload${path}`, {
      method,
      headers: { authorization: `Bearer ${token}` },
      ...(body ? { body: body as BodyInit } : {}),
    });
    expect(response.ok, `${method} ${path}: ${response.status}`).toBe(true);
    return response;
  };
  const put = async (file: Uint8Array) => {
    const sha256 = createHash("sha256").update(file).digest("hex");
    await send("PUT", `/files/${sha256}`, file);
    return sha256;
  };
  const word = {
    kind: "vocab" as const,
    word: WORD,
    translation: "Brettspiel",
    language: "en",
    translationLanguage: "de",
    sound: { src: "sounds/board-game.webm", sha256: await put(recording) },
    image: { src: "images/board-game.webp", sha256: await put(picture) },
  };
  const feed = {
    format: 1,
    source: { title: "English vocabulary", language: "en" },
    items: [{ id: "board-game", policy: "memorize", ...word }],
  };
  await send("POST", "", gzipSync(JSON.stringify(feed)));

  const { sources } = (await (await send("GET", "")).json()) as { sources: { id: string }[] };
  const events = await reviewsBefore(sources[0]?.id ?? "", await revision(word));
  const saved = await user.rpc("save_learning_events", { p_events: events });
  if (saved.error) throw new Error(saved.error.message);
}

test("VOC-17 to VOC-19, VOC-29, MEDIA-10, MEDIA-12, MEDIA-15: a word is heard and its picture seen offline once the device has room, and the word is shown to a user who can't listen", async ({
  context,
  page,
}) => {
  // Every sound the page starts, and whether it played to its end.
  await context.addInitScript(() => {
    const played: { src: string; ended: boolean }[] = [];
    Object.assign(window, { played });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      const entry = { src: this.src, ended: false };
      played.push(entry);
      this.addEventListener("ended", () => {
        entry.ended = true;
      });
      return play.call(this);
    };
  });
  const played = () =>
    page.evaluate(
      () => (window as unknown as { played: { src: string; ended: boolean }[] }).played,
    );

  // At first the device is full: the browser refuses every file.
  await context.addInitScript(() => {
    if (localStorage.getItem("has-room")) return;
    Cache.prototype.put = () => Promise.reject(new DOMException("", "QuotaExceededError"));
  });

  await page.goto("/");
  await upload(await recordTone(page), await drawPicture(page));
  await signInBuild(context, page, "E2E_SOUNDS");

  // MEDIA-15: the source's screen says so. With the next start, there is room.
  await page.getByRole("button", { name: messages.nav.sources }).click();
  await page.getByRole("button", { name: /^English vocabulary/ }).click();
  await expect(page.getByText(messages.source.files(0, 2, "both", "noRoom"))).toBeVisible();
  await page.evaluate(() => localStorage.setItem("has-room", "yes"));
  await page.reload();

  // Search says that the sound is there, and the app then needs no connection.
  await page.getByRole("button", { name: messages.nav.search }).click();
  await page.getByRole("searchbox").fill(WORD);
  await page.getByRole("button", { name: new RegExp(`^${WORD}`) }).click();
  const play = page.getByRole("button", { name: messages.word.playWord(WORD) });
  await expect(play).toBeVisible();
  const picture = page.locator("img");
  await expect(picture).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();

  // VOC-18: the word plays by itself, and nothing on the card gives it away.
  const w = messages.word;
  const learn = () => page.getByRole("button", { name: messages.today.learn, exact: true }).click();
  const show = page.getByRole("button", { name: messages.session.showAnswer });
  const asked = page.getByRole("heading", { level: 1, name: WORD });
  await learn();
  await expect(show).toBeFocused();
  await expect(page.getByRole("button", { name: w.play, exact: true })).toBeVisible();
  await expect(asked).toHaveCount(0);
  await expect(picture).toHaveCount(0);
  const heard = { src: expect.stringMatching(/^blob:/), ended: true };
  await expect.poll(played).toEqual([heard]);

  // VOC-17: turned over, it plays only when selected, and the keys still belong to the card.
  await show.click();
  await expect(asked).toBeVisible();
  await expect(page.getByText("Brettspiel", { exact: true })).toBeVisible();
  // VOC-29, MEDIA-16: the picture comes with the translation, whole, and no higher than 12rem.
  await expect(picture).toHaveJSProperty("naturalWidth", 320);
  await expect(picture).toHaveAttribute("src", /^blob:/);
  expect(await picture.boundingBox()).toMatchObject({ width: 256, height: 192 });
  const good = page.getByRole("button", { name: /^Good/ });
  await expect(good).toBeFocused();
  expect(await played()).toHaveLength(1);
  await play.click();
  await expect.poll(played).toEqual([heard, heard]);
  await expect(good).toBeFocused();

  // VOC-6, VOC-19: opened again, it is heard again, until the user can't
  // listen; that holds after the app was closed too.
  await page.getByRole("button", { name: messages.session.endSession }).click();
  await learn();
  await page.getByRole("button", { name: w.cantListen }).click();
  await expect(asked).toBeVisible();
  await expect(show).toBeFocused();
  await page.reload();
  await learn();
  await expect(asked).toBeVisible();
  expect(await played()).toEqual([]);
});
