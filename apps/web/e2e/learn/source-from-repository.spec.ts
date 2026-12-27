// A vocabulary list that starts as a file and is then uploaded by its private
// repository, on the local stack (docs/architecture/uploads.md, UP-3, UP-9,
// UP-11). Its user is its own, so Today and Library show only this list.

import { createHash, randomUUID } from "node:crypto";
import { gzipSync } from "node:zlib";
import { expect, type Page, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { expectAccessible } from "../accessible";
import { signIn } from "../client";
import {
  closePanel,
  librarySource,
  missingMedia,
  nextReviewPrefix,
  openAdd,
  openSource,
  ratingButton,
  searchField,
  searchResult,
} from "../home";

type BackendModule = typeof import("../../src/lib/backend");

const SOURCES = "http://localhost:3002";
const title = "English vocabulary";
const m = messages.source;

const recording = new Uint8Array(Buffer.from(`ID3${randomUUID()}`));
const sha256 = createHash("sha256").update(recording).digest("hex");

const word = (id: string, english: string, german: string, extra = {}) => ({
  id,
  kind: "vocab",
  policy: "memorize",
  word: english,
  translation: german,
  language: "en",
  translationLanguage: "de",
  ...extra,
});

const THOROUGH = word("thorough", "thorough", "gründlich");
const list = (...items: object[]) => ({ format: 1, source: { title, language: "en" }, items });

/** A new access token for the signed-in user, as the Agents and repositories panel creates it. */
function createToken(page: Page) {
  return page.evaluate(async () => {
    const url = "/src/lib/backend.ts"; // a URL on the dev server, loaded in the page
    const { backend } = (await import(url)) as BackendModule;
    const { data, error } = await backend().rpc("create_access_token", {
      p_name: "Repository",
      p_days: 30,
    });
    if (error) throw new Error(error.message);
    return data as string;
  });
}

test("UP-3, UP-9, UP-11, MEDIA-10: a repository takes over a list from a file, with its progress, and its uploads wait once the user says so", async ({
  page,
}) => {
  await page.goto("/");
  expect(await signIn(page, "E2E_REPOSITORY")).toBeNull();
  await page.reload();

  // The list as a file, with one word learned.
  await openAdd(page);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: messages.addSource.chooseFile, exact: true }).click();
  await (await chooser).setFiles({
    name: "learn.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(list(THOROUGH))),
  });
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  await page.getByRole("button", { name: messages.home.startLearning, exact: true }).click();
  await page.getByRole("button", { name: messages.session.showAnswer }).click();
  await ratingButton(page, 4).click();
  await expect(page.getByRole("heading", { name: messages.done.title })).toBeVisible();

  const token = await createToken(page);
  const send = async (method: string, path: string, body?: Uint8Array) => {
    const response = await fetch(`${SOURCES}/upload${path}`, {
      method,
      headers: { authorization: `Bearer ${token}` },
      ...(body ? { body: body as BodyInit } : {}),
    });
    expect(response.ok, `${method} ${path}`).toBe(true);
    return response;
  };
  const upload = async (id: string, ...items: object[]) =>
    (await send("POST", `?source=${id}`, gzipSync(JSON.stringify(list(...items))))).json();

  // The repository finds the list by its title (UP-3), and adds a word.
  const { sources } = await (await send("GET", "")).json();
  expect(sources).toMatchObject([{ title, origin: "file", added: true, items: 1 }]);
  const [{ id }] = sources;
  const BOARD_GAME = word("board-game", "board game", "Brettspiel");
  expect(await upload(id, THOROUGH, BOARD_GAME)).toMatchObject({ result: "updated", added: 1 });

  // The device follows at its next start, without asking.
  await page.reload();
  await openSource(page, title);
  await expect(page.getByText(m.uploaded(new Date()))).toBeVisible();
  await expect(page.getByText(messages.preview.items(2, { memorize: 2 }))).toBeVisible();
  await expect(
    page.getByText(m.lastUpdate(new Date(), { added: 1, changed: 0, removed: 0 })),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: m.updateFromFile })).toHaveCount(0);
  const auto = page.getByRole("switch", { name: m.autoUpdate });
  await expect(auto).toBeChecked();
  await expect(page.getByText(m.autoUpdateUploads.on)).toBeVisible();
  await expectAccessible(page);

  // The word learned before keeps its progress.
  await closePanel(page);
  await searchField(page).fill("thorough");
  await searchResult(page, "thorough").click();
  await expect(page.getByRole("article").getByText(nextReviewPrefix, { exact: false })).toHaveCount(
    1,
  );

  // Switched off, an upload waits for the user, who sees the new recording.
  await openSource(page, title);
  await auto.click();
  await expect(auto).not.toBeChecked();
  await expect(page.getByText(m.autoUpdateUploads.off)).toBeVisible();
  await send("PUT", `/files/${sha256}`, recording);
  const sound = { src: "sounds/board-game.mp3", sha256 };
  expect(await upload(id, THOROUGH, { ...BOARD_GAME, sound })).toMatchObject({
    result: "waits",
    changed: 1,
  });
  await page.reload();
  await expect(librarySource(page, title)).toContainText(messages.library.update);
  await openSource(page, title);
  await page.getByRole("button", { name: messages.updates.showChanges }).click();
  await page.getByRole("button", { name: /^board game/ }).click();
  await expect(page.getByText(messages.changes.sound.after)).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: messages.updates.update, exact: true }).click();
  await expect(page.getByText(messages.updates.upToDate(title))).toBeVisible();
  await expect(auto).not.toBeChecked();

  // The recording follows onto the device (MEDIA-10), byte for byte.
  await expect
    .poll(() =>
      page.evaluate(async (hash) => {
        const url = "/src/lib/media-files.ts"; // a URL on the dev server, loaded in the page
        const { readFile } = (await import(url)) as typeof import("../../src/lib/media-files");
        const sound = await readFile(hash);
        return sound && { type: sound.type, bytes: [...new Uint8Array(await sound.arrayBuffer())] };
      }, sha256),
    )
    .toEqual({ type: "audio/mpeg", bytes: [...recording] });
  await expect(missingMedia(page)).toHaveCount(0);
});
