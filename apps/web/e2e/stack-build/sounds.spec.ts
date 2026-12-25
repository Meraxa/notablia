// A word with a recording in a production build: its private repository
// uploads it, the device downloads it, and the user plays it offline, under
// the policy of a real build (docs/architecture/media.md, "How the rules are
// checked"; vocabulary.md, VOC-17).
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { createClient } from "@aws-amplifygen3/backend-client-js";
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

/** Uploads a list of one word with its recording, as its repository does (UP-3). */
async function upload(recording: Uint8Array) {
  const user = createClient("http://localhost:3001", "hpk_v1.local", {
    auth: { authMode: "token" },
  });
  const { error } = await user.auth.signIn.email(testUser("E2E_SOUNDS"));
  if (error) throw new Error(error.message);
  const { data: token } = await user.rpc("create_access_token", {
    p_name: "Repository",
    p_days: 30,
  });
  const send = async (method: string, path: string, body: Uint8Array) => {
    const response = await fetch(`${SOURCES}/upload${path}`, {
      method,
      headers: { authorization: `Bearer ${token}` },
      body: body as BodyInit,
    });
    expect(response.ok, `${method} ${path}: ${response.status}`).toBe(true);
  };
  const sha256 = createHash("sha256").update(recording).digest("hex");
  await send("PUT", `/files/${sha256}`, recording);
  const feed = {
    format: 1,
    source: { title: "English vocabulary", language: "en" },
    items: [
      {
        id: "board-game",
        kind: "vocab",
        policy: "memorize",
        word: WORD,
        translation: "Brettspiel",
        language: "en",
        translationLanguage: "de",
        sound: { src: "sounds/board-game.webm", sha256 },
      },
    ],
  };
  await send("POST", "", gzipSync(JSON.stringify(feed)));
}

test("VOC-17, MEDIA-10, MEDIA-12: a word's sound plays offline, only when selected", async ({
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

  await page.goto("/");
  await upload(await recordTone(page));
  await signInBuild(context, page, "E2E_SOUNDS");

  // Search says that the sound is there, and the app then needs no connection.
  await page.getByRole("button", { name: messages.nav.search }).click();
  await page.getByRole("searchbox").fill(WORD);
  await page.getByRole("button", { name: new RegExp(`^${WORD}`) }).click();
  const play = page.getByRole("button", { name: messages.word.playWord(WORD) });
  await expect(play).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();

  await page.getByRole("button", { name: messages.today.learn, exact: true }).click();
  const show = page.getByRole("button", { name: messages.session.showAnswer });
  await expect(show).toBeVisible();
  // Which side the word is on follows from the source's ID (VOC-2).
  await show.click();
  await expect(play).toBeVisible();
  const good = page.getByRole("button", { name: /^Good/ });
  await expect(good).toBeFocused();
  expect(await played()).toEqual([]);
  await play.click();
  await expect.poll(played).toEqual([{ src: expect.stringMatching(/^blob:/), ended: true }]);
  // The keys still belong to the card.
  await expect(good).toBeFocused();
});
