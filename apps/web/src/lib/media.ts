import type { Card } from "@notablia/scheduler";
import { skillsOf, vocabContent } from "@/kinds";
import { backend } from "./backend";
import { savesData } from "./connection";
import { gatedOn } from "./courses";
import { type DeviceDb, deviceDb, type ItemRow, type MediaRow, type SourceRow } from "./db";
import { oneAtATime } from "./one-at-a-time";
import { sourcesEndpoint } from "./sources";
import { activeSources, newItemsOf, scheduledCards } from "./start";

// The sounds of the accepted versions on the device: which it needs, in which
// order it gets them, and which it no longer needs.
// docs/architecture/media.md, "On the device" (MEDIA-9 to MEDIA-14).

/** The most files the source function takes in one request (MEDIA-9). */
export const FILES_PER_REQUEST = 200;

/** The first group (MEDIA-14): cards due within this time, and this many new items. */
const SOON_MS = 7 * 24 * 60 * 60_000;
const SOON_NEW_ITEMS = 100;

/** An answer has up to 4 MB, which takes a while on a slow connection. */
const TIMEOUT_MS = 120_000;

/** An answer of the source function: files, and the hashes it can't give. */
export interface MediaAnswer {
  files: MediaRow[];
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

/** The hash of an item's sound, or null when it has none. */
export function soundOf(item: Pick<ItemRow, "kind" | "content">): string | null {
  return vocabContent(item)?.sound ?? null;
}

/** The different sounds of a source's items (MEDIA-14). */
export async function sourceSounds(feedId: string, db: DeviceDb = deviceDb()): Promise<string[]> {
  const items = await db.items.where("feedId").equals(feedId).toArray();
  return [...soundsOf(items)];
}

function soundsOf(items: readonly ItemRow[]): Set<string> {
  return new Set(items.flatMap((item) => soundOf(item) ?? []));
}

/**
 * The items whose sounds come first (MEDIA-14): those with a card due within
 * a week or with a direction still to learn, and the next 100 without a card,
 * in the order they are introduced (SCH-6). Paused sources wait (SRC-21).
 */
function itemsSoon(
  sources: readonly SourceRow[],
  items: readonly ItemRow[],
  cards: readonly Card[],
  gated: ReadonlySet<string>,
  now: Date,
): ItemRow[] {
  const active = activeSources(sources, now);
  const until = now.getTime() + SOON_MS;
  const due = new Set(
    scheduledCards(active, items, cards)
      .filter((card) => card.dueAt.getTime() <= until)
      .map((card) => card.cardId),
  );
  const rated = new Set(cards.map((card) => card.cardId));
  const place = new Map(
    newItemsOf(active, items, cards, gated).map((item) => [item.skillId, item]),
  );
  const learning: ItemRow[] = [];
  const fresh: { item: ItemRow; position: number; sourceOrder: number }[] = [];
  for (const item of items) {
    const skills = skillsOf(item);
    const next = skills.flatMap((skill) => place.get(skill) ?? [])[0];
    if (skills.some((skill) => due.has(skill))) learning.push(item);
    else if (next && skills.some((skill) => rated.has(skill))) learning.push(item);
    else if (next) fresh.push({ item, ...next });
  }
  fresh.sort((a, b) => a.position - b.position || a.sourceOrder - b.sourceOrder);
  return [...learning, ...fresh.slice(0, SOON_NEW_ITEMS).map(({ item }) => item)];
}

/**
 * Brings the device's sounds in line with its items: deletes those no
 * accepted version uses (MEDIA-11), then downloads the missing ones, one
 * answer after the other, those needed soon first (MEDIA-14). What `wait`
 * says is asked before each answer, so a phone that leaves the Wi-Fi stops
 * after the current one. Rejects when an answer fails; what arrived stays,
 * and the next run goes on. After a sign-out `db` is closed, so nothing more
 * is written (ACC-10).
 */
export async function downloadMedia(
  db: DeviceDb = deviceDb(),
  now: Date = new Date(),
  load: (hashes: readonly string[]) => Promise<MediaAnswer> = fetchMedia,
  wait: () => boolean = savesData,
): Promise<void> {
  const [sources, items, stored] = await Promise.all([
    db.sources.orderBy("addedAt").toArray(),
    db.items.toArray(),
    db.media.toCollection().primaryKeys(),
  ]);
  const order = new Map(sources.map((source, index) => [source.feedId, index]));
  const inOrder = items
    .filter((item) => order.has(item.feedId))
    .sort(
      (a, b) => (order.get(a.feedId) ?? 0) - (order.get(b.feedId) ?? 0) || a.position - b.position,
    );
  const used = soundsOf(inOrder);
  const unused = stored.filter((sha256) => !used.has(sha256));
  if (unused.length > 0) await db.media.bulkDelete(unused);

  const here = new Set(stored);
  if ([...used].every((sha256) => here.has(sha256))) return;
  const [cards, studies] = await Promise.all([db.cards.toArray(), db.studyEvents.toArray()]);
  const soon = soundsOf(
    itemsSoon(sources, inOrder, cards, gatedOn(sources, inOrder, studies), now),
  );
  const missing = (sounds: Iterable<string>) =>
    new Set([...sounds].filter((sha256) => !here.has(sha256)));
  await loadAll(missing(soon), db, load, () => false);
  await loadAll(missing([...used].filter((sha256) => !soon.has(sha256))), db, load, wait);
}

/** Downloads and stores `sounds`, one answer after the other, until `wait` says to stop. */
async function loadAll(
  sounds: Set<string>,
  db: DeviceDb,
  load: (hashes: readonly string[]) => Promise<MediaAnswer>,
  wait: () => boolean,
): Promise<void> {
  while (sounds.size > 0 && !wait()) {
    const { files, missing } = await load([...sounds].slice(0, FILES_PER_REQUEST));
    if (files.length + missing.length === 0) throw new Error("The answer holds nothing.");
    await db.media.bulkPut(files);
    // What didn't fit into the answer stays, and is asked for again.
    for (const sha256 of [...files.map((file) => file.sha256), ...missing]) sounds.delete(sha256);
  }
}

const runOnce = oneAtATime(() => downloadMedia());

/**
 * Downloads the missing sounds in the background, one run at a time: after
 * every read of the subscriptions (DEV-5) and when the connection changes
 * (MEDIA-14). Never rejects: the next occasion goes on.
 */
export async function syncMedia(): Promise<void> {
  if (!navigator.onLine) return;
  await runOnce().catch(() => {});
}
