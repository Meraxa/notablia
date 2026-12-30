import {
  type Card,
  type MarkEvent,
  markedSkills,
  type ResetEvent,
  type ReviewEvent,
  recordMark,
  recordReset,
} from "@notablia/scheduler";
import {
  closeDeviceDb,
  type DeviceDb,
  deviceDb,
  SET_ASIDE,
  type Unsaved,
  utcOffset,
  WAITING,
} from "./db";
import { PENDING_SIGN_OUT_KEY } from "./pending-sign-out";

// The account's data on this device (ACC-8, ACC-10, ACC-11, DEV-2 to DEV-4, DEV-9).
// docs/architecture/accounts.md, "How sign-out works", and device-data.md.

const APP_KEY_PREFIX = "notablia.";
const ACCOUNT_KEY = "notablia.account";
/**
 * Where the backend client keeps the session (`<storageKey>:session`). Outside
 * the `notablia.` prefix, so claiming the device for an account keeps the
 * session that was just created.
 */
export const SESSION_STORAGE_KEY = "notablia-auth";
/** The service worker's cache of the app shell, which stays so the app opens offline. */
const APP_SHELL_CACHE_PREFIX = "workbox-precache";

/** The account the device's data belongs to, kept so the app can start without the backend (DEV-9). */
export interface Account {
  id: string;
  name: string;
  email: string;
}

function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = request.onerror = request.onblocked = () => resolve();
  });
}

/**
 * Deletes the account's data from the device (ACC-10): every IndexedDB
 * database, every cache but the app shell, and the app's `localStorage` keys
 * except a sign-out still waiting for the backend.
 */
export async function clearAccountData(): Promise<void> {
  // An open connection would block the deletion.
  closeDeviceDb();
  if (typeof indexedDB !== "undefined" && "databases" in indexedDB) {
    const databases = await indexedDB.databases();
    await Promise.all(databases.flatMap(({ name }) => (name ? [deleteDatabase(name)] : [])));
  }
  if (typeof caches !== "undefined") {
    const names = await caches.keys();
    await Promise.all(
      names
        .filter((name) => !name.startsWith(APP_SHELL_CACHE_PREFIX))
        .map((name) => caches.delete(name)),
    );
  }
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(APP_KEY_PREFIX) && key !== PENDING_SIGN_OUT_KEY)
      localStorage.removeItem(key);
  }
}

/** The account the device's data belongs to, if any. */
export function storedAccount(): Account | null {
  const stored = localStorage.getItem(ACCOUNT_KEY);
  if (!stored) return null;
  try {
    const account = JSON.parse(stored) as Partial<Account>;
    if (typeof account.id !== "string" || !account.id) return null;
    return { id: account.id, name: account.name ?? "", email: account.email ?? "" };
  } catch {
    return null;
  }
}

/**
 * Marks the device's data as the signed-in account's. Data that a different
 * account left behind, for example after its session expired, is deleted first (ACC-8).
 */
export async function claimDeviceFor(account: Account): Promise<void> {
  // An entry that can't be read belongs to an unknown account: its data goes too.
  const claimed = localStorage.getItem(ACCOUNT_KEY) !== null;
  if (claimed && storedAccount()?.id !== account.id) await clearAccountData();
  localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
}

/** Whether the backend client keeps a session on this device. */
export function hasStoredSession(): boolean {
  return localStorage.getItem(`${SESSION_STORAGE_KEY}:session`) !== null;
}

/**
 * Keeps a rating: its review event and the card's new state, in one
 * transaction (DEV-2). Events are only ever added (DEV-3): an event whose ID
 * is already stored fails the whole transaction.
 */
export async function recordReview(
  event: ReviewEvent,
  card: Card,
  db: DeviceDb = deviceDb(),
): Promise<void> {
  await db.transaction("rw", db.reviews, db.cards, async () => {
    // Not saved to the account until the backend confirms it (SYNC-1).
    await db.reviews.add({ ...event, unsaved: 1 });
    await db.cards.put(card);
  });
}

/**
 * Writes an item's decisions together; a failed write leaves every skill as it
 * was (DEV-20). They always count: one that the clock puts before the latest
 * of these skills, which a device whose clock is ahead can make, gets the time
 * just after it (SCH-30).
 */
export async function recordMarks(
  skills: readonly string[],
  kind: MarkEvent["kind"],
  revision: string,
  at: Date,
  db: DeviceDb = deviceDb(),
): Promise<MarkEvent[]> {
  // A single bulkAdd outside a transaction can partially succeed.
  return db.transaction("rw", db.markEvents, async () => {
    const earlier = await db.markEvents.where("skillId").anyOf(skills).toArray();
    const latest = Math.max(...earlier.map((event) => event.markedAt.getTime()));
    const markedAt = new Date(Math.max(at.getTime(), latest + 1));
    const events = skills.map((skillId) =>
      recordMark({ skillId, kind, revision, markedAt, utcOffset: utcOffset(at) }),
    );
    await db.markEvents.bulkAdd(events.map((event) => ({ ...event, unsaved: WAITING })));
    return events;
  });
}

/**
 * Starts skills over (UPD-11): records a reset event for each, with the
 * item's new revision, and deletes its card, in one transaction, so the skill
 * is new again. Earlier events stay (DEV-3). Resolves to the events.
 */
export async function recordResets(
  skills: readonly { skillId: string; revision: string }[],
  at: Date,
  db: DeviceDb = deviceDb(),
): Promise<ResetEvent[]> {
  const events = skills.map(({ skillId, revision }) =>
    recordReset({ skillId, revision, resetAt: at, utcOffset: utcOffset(at) }),
  );
  await db.transaction("rw", db.resetEvents, db.cards, db.markEvents, async () => {
    const marked = markedSkills(
      await db.markEvents
        .where("skillId")
        .anyOf(skills.map(({ skillId }) => skillId))
        .toArray(),
    );
    // Reset a marked item by first taking its marks back (UPD-11).
    for (const { skillId, revision } of skills) {
      if (marked.has(skillId)) await recordMarks([skillId], "unmark", revision, at, db);
    }
    // Not saved to the account until the backend confirms it (SYNC-1).
    await db.resetEvents.bulkAdd(events.map((event) => ({ ...event, unsaved: 1 as const })));
    await db.cards.bulkDelete(events.map((event) => event.skillId));
  });
  return events;
}

/** What isn't saved to the account (DEV-4): feedback, resets and finished lessons count as reviews too. */
export interface UnsavedReviews {
  /** They go up with the next sync (SYNC-1). */
  waiting: number;
  /** The backend can't read them (SYNC-13). */
  setAside: number;
}

/** Reviews on this device that the backend hasn't confirmed yet, for the account menu (SYNC-11). */
export async function unsavedReviews(db: DeviceDb = deviceDb()): Promise<UnsavedReviews> {
  const count = async (mark: Unsaved) => {
    const counts = await Promise.all([
      db.reviews.where("unsaved").equals(mark).count(),
      db.resurfaceEvents.where("unsaved").equals(mark).count(),
      db.resetEvents.where("unsaved").equals(mark).count(),
      db.studyEvents.where("unsaved").equals(mark).count(),
      db.markEvents.where("unsaved").equals(mark).count(),
    ]);
    return counts.reduce((sum, count) => sum + count, 0);
  };
  const [waiting, setAside] = await Promise.all([count(WAITING), count(SET_ASIDE)]);
  return { waiting, setAside };
}

/** All reviews that signing out would lose, those set aside included (DEV-4, ACC-11). */
export async function unsavedReviewCount(db: DeviceDb = deviceDb()): Promise<number> {
  const { waiting, setAside } = await unsavedReviews(db);
  return waiting + setAside;
}
