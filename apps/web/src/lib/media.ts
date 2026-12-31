import { type Card, isItemMarked, quotesForToday, type StudyEvent } from "@notablia/scheduler";
import { filesOf, skillsOf, type UsedFiles } from "@/kinds";
import { backend } from "./backend";
import { savesData } from "./connection";
import { gatedOn, nextLessonItems, readLessonEvents } from "./courses";
import { currentStart, type DeviceDb, deviceDb, type ItemRow, type SourceRow } from "./db";
import { storedAccount } from "./device-data";
import { readMarked } from "./marks";
import {
  deleteAllFiles,
  deleteFiles,
  type MediaFile,
  storedFiles,
  storeFiles,
} from "./media-files";
import { oneAtATime } from "./one-at-a-time";
import { readSettings } from "./settings";
import { sourcesEndpoint } from "./sources";
import { activeSources, deviceTimeZone, newItemsOf, quotesOf, scheduledCards } from "./start";
import { isLoaded } from "./sync";

// The sounds and pictures of the accepted versions on the device: which it needs, in which
// order it gets them, and which it no longer needs.
// docs/architecture/media.md, "On the device" (MEDIA-9 to MEDIA-15).

/** The most files the source function takes in one request (MEDIA-9). */
export const FILES_PER_REQUEST = 200;

/** On a mobile connection fewer, so that a slow one gets an answer in time. */
export const FILES_PER_MOBILE_REQUEST = 25;

/** The first group (MEDIA-14): cards due within this time, and this many new items. */
const SOON_MS = 7 * 24 * 60 * 60_000;
const SOON_NEW_ITEMS = 100;

/** An answer has up to 4 MB, which takes a while on a slow connection. */
const TIMEOUT_MS = 120_000;

/** An answer of the source function: files, and the hashes it can't give. */
export interface MediaAnswer {
  files: MediaFile[];
  missing: string[];
}

/** Takes an answer apart: the header's length in 4 bytes, the header, then the files' bytes (MEDIA-9). */
export function readMediaAnswer(answer: ArrayBuffer): MediaAnswer {
  const length = new DataView(answer).getUint32(0);
  const { files, missing } = JSON.parse(
    new TextDecoder().decode(new Uint8Array(answer, 4, length)),
  ) as { files: { sha256: string; type: string; bytes: number }[]; missing: string[] };
  let at = 4 + length;
  return {
    missing,
    files: files.map(({ sha256, type, bytes }) => {
      const start = at;
      at += bytes;
      // A slice never fails, so an answer cut short would store broken files.
      if (at > answer.byteLength) throw new Error("The answer is incomplete.");
      return { sha256, type, bytes: answer.slice(start, at) };
    }),
  };
}

async function fetchMedia(hashes: readonly string[]): Promise<MediaAnswer> {
  const { data } = await backend().auth.token();
  if (!data?.token) throw new Error("No session.");
  const response = await fetch(sourcesEndpoint("/media"), {
    method: "POST",
    headers: { authorization: `Bearer ${data.token}`, "content-type": "application/json" },
    body: JSON.stringify({ files: hashes }),
    credentials: "omit",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`The source function answered ${response.status}.`);
  return readMediaAnswer(await response.arrayBuffer());
}

/**
 * The different files of a hosted source's items (MEDIA-14). Those of a
 * feed with an address aren't on notablia, so none of them can come (UP-6).
 */
export async function sourceFiles(feedId: string, db: DeviceDb = deviceDb()): Promise<UsedFiles> {
  const source = await db.sources.get(feedId);
  if (!source || source.url !== null) return { sounds: [], pictures: [] };
  const used = (await db.items.where("feedId").equals(feedId).toArray()).map(filesOf);
  return {
    sounds: [...new Set(used.flatMap(({ sounds }) => sounds))],
    pictures: [...new Set(used.flatMap(({ pictures }) => pictures))],
  };
}

/** Every file these items use, each once, in the items' order. */
function allFiles(items: readonly ItemRow[]): Set<string> {
  const files = new Set<string>();
  for (const item of items) {
    const { sounds, pictures } = filesOf(item);
    for (const sha256 of sounds) files.add(sha256);
    for (const sha256 of pictures) files.add(sha256);
  }
  return files;
}

/**
 * The items whose files come first (MEDIA-14): those with a card due within
 * a week or with a direction still to learn, the `quotes` of today, each course's next lesson with
 * what it practises, and the next 100 new items without a card, for which the
 * sources take turns (SCH-6). Paused sources wait (SRC-21), and marked items
 * don't come up (SCH-26). `items` are in feed order.
 */
function itemsSoon(
  sources: readonly SourceRow[],
  items: readonly ItemRow[],
  cards: readonly Card[],
  studies: readonly StudyEvent[],
  quotes: readonly string[],
  marked: ReadonlySet<string>,
  now: Date,
): ItemRow[] {
  const gated = gatedOn(sources, items, studies);
  const active = activeSources(sources, now);
  const until = now.getTime() + SOON_MS;
  const due = new Set([
    ...quotes,
    ...scheduledCards(active, items, cards)
      .filter((card) => card.dueAt.getTime() <= until)
      .map((card) => card.cardId),
  ]);
  const rated = new Set(cards.map((card) => card.cardId));
  const isNew = new Set(newItemsOf(active, items, cards, gated).map((item) => item.skillId));
  const learning: ItemRow[] = [];
  const fresh = new Map<string, ItemRow[]>(active.map((source) => [source.feedId, []]));
  for (const item of items) {
    const skills = skillsOf(item);
    if (isItemMarked(skills, marked)) continue;
    const toLearn = skills.some((skill) => isNew.has(skill));
    if (skills.some((skill) => due.has(skill) || (toLearn && rated.has(skill)))) {
      learning.push(item);
    } else if (toLearn) fresh.get(item.feedId)?.push(item);
  }
  const turns = [...fresh.values()].flatMap((own) => own.map((item, turn) => ({ item, turn })));
  // The sort is stable: within a turn, the source added first comes first.
  turns.sort((a, b) => a.turn - b.turn);
  return [
    ...learning,
    ...nextLessonItems(active, items, studies),
    ...turns.slice(0, SOON_NEW_ITEMS).map(({ item }) => item),
  ];
}

/** What the device needs next, by what it holds now, and what it no longer needs. */
async function plan(db: DeviceDb, account: string, now: Date, unavailable: ReadonlySet<string>) {
  const [sources, items, stored] = await Promise.all([
    db.sources.orderBy("addedAt").toArray(),
    db.items.toArray(),
    db.media.toCollection().primaryKeys(),
  ]);
  const hosted = sources.filter((source) => source.url === null);
  const order = new Map(hosted.map((source, index) => [source.feedId, index]));
  const place = (item: ItemRow) => order.get(item.feedId) ?? 0;
  const inOrder = items
    .filter((item) => order.has(item.feedId))
    .sort((a, b) => place(a) - place(b) || a.position - b.position);
  const used = allFiles(inOrder);
  const unused = stored.filter((sha256) => !used.has(sha256));
  const here = new Set(stored);
  const missing = (files: Iterable<string>) =>
    [...files].filter((sha256) => !here.has(sha256) && !unavailable.has(sha256));

  const rest = missing(used);
  if (rest.length === 0) return { unused, soon: [], rest };
  const [cards, { studies }, events, marked, settings] = await Promise.all([
    db.cards.toArray(),
    readLessonEvents(db),
    db.resurfaceEvents.toArray(),
    readMarked(db),
    readSettings(db),
  ]);
  // Drawn from all sources, as the session does (RES-1).
  const { left } = quotesForToday({
    quotes: quotesOf(activeSources(sources, now), items, gatedOn(sources, items, studies)),
    events,
    account,
    now,
    timeZone: deviceTimeZone(),
    perDay: settings["quotes-per-day"],
  });
  const soon = itemsSoon(hosted, inOrder, cards, studies, left, marked, now);
  return { unused, soon: missing(allFiles(soon)), rest };
}

/** The start in which the device had no room for a file (MEDIA-15). */
let fullSince: object | null = null;
const roomListeners = new Set<() => void>();

/** Whether the device had no room for a file since the app started (MEDIA-15). */
export function hasNoRoom(): boolean {
  return fullSince === currentStart();
}

/** For `useSyncExternalStore`: calls `listener` when the device runs out of room. */
export function onNoRoom(listener: () => void): () => void {
  roomListeners.add(listener);
  return () => roomListeners.delete(listener);
}

/** Lets the `media` table say which files are on the device, whatever happened to either. */
async function matchFiles(db: DeviceDb): Promise<void> {
  const [files, rows] = await Promise.all([storedFiles(), db.media.toCollection().primaryKeys()]);
  const here = new Set(files);
  const known = new Set(rows);
  const gone = rows.filter((sha256) => !here.has(sha256));
  const found = files.filter((sha256) => !known.has(sha256));
  if (gone.length > 0) await db.media.bulkDelete(gone);
  if (found.length > 0) await db.media.bulkPut(found.map((sha256) => ({ sha256 })));
}

/**
 * Brings the device's files in line with its items: deletes those no
 * accepted version uses (MEDIA-11), then downloads the missing ones, one
 * answer after the other, those needed soon first (MEDIA-14). Each answer is
 * planned anew, so a source or cards that arrive meanwhile count, and a phone
 * that leaves the Wi-Fi stops after the current one. Rejects when an answer
 * fails; what arrived stays, and the next run goes on. Without room for a
 * file, nothing more is asked for until the next start (MEDIA-15).
 */
export async function downloadMedia(
  db: DeviceDb = deviceDb(),
  now: () => Date = () => new Date(),
  load: (hashes: readonly string[]) => Promise<MediaAnswer> = fetchMedia,
  saves: () => boolean = savesData,
): Promise<void> {
  const account = storedAccount()?.id;
  // What the function can't give is asked for again with the next run.
  const unavailable = new Set<string>();
  await matchFiles(db);
  for (;;) {
    const { unused, soon, rest } = await plan(db, account ?? "", now(), unavailable);
    if (unused.length > 0) {
      await db.media.bulkDelete(unused);
      await deleteFiles(unused);
    }
    if (hasNoRoom()) return;
    const saving = saves();
    const next = soon.length > 0 ? soon : saving ? [] : rest;
    if (next.length === 0) return;
    const { files, missing } = await load(
      next.slice(0, saving ? FILES_PER_MOBILE_REQUEST : FILES_PER_REQUEST),
    );
    if (files.length + missing.length === 0) throw new Error("The answer holds nothing.");
    // Signed out meanwhile, maybe in another tab: nothing more is stored (ACC-10).
    if (storedAccount()?.id !== account) return;
    const kept = await storeFiles(files);
    if (storedAccount()?.id !== account) return deleteAllFiles();
    await db.media.bulkPut(kept.map((sha256) => ({ sha256 })));
    if (kept.length < files.length) {
      fullSince = currentStart();
      for (const listener of roomListeners) listener();
    }
    for (const sha256 of missing) unavailable.add(sha256);
  }
}

const runOnce = oneAtATime(() => downloadMedia());

/**
 * Downloads the missing files in the background, one run at a time: after
 * every read of the subscriptions (DEV-5) and back on Wi-Fi (MEDIA-14). A new
 * device waits until it has the account's cards (SYNC-9), which say what is
 * needed soon. Never rejects: the next occasion goes on.
 */
export async function syncMedia(): Promise<void> {
  if (!navigator.onLine) return;
  try {
    if (await isLoaded()) await runOnce();
  } catch {
    // Offline, a failed answer, or no room left on the device.
  }
}
