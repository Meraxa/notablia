// Only the comparison: the package's index also loads the feed check, whose
// schema compiler needs eval, which the app's CSP forbids (APP-9).
import { compareVersions, isBigChange } from "@notablia/feed/compare";
import { backend } from "./backend";
import { type DeviceDb, deviceDb, type ItemRow } from "./db";
import { recordResets } from "./device-data";
import { allItems, dataApi, type SourcesApi, syncSources } from "./downloads";
import { conceptContent, quoteContent, skillOf } from "./kinds";
import { markdownText } from "./markdown";
import { syncEventsNow } from "./sync";
import { versionItem } from "./updates";

// Reviewing and accepting an update (docs/architecture/content-updates.md,
// UPD-8 to UPD-16, UPD-21, UPD-22).

/** An item's content as a card shows it: a concept's explanation, or a quote. */
export type ItemContent =
  | { kind: "concept"; body: string }
  | {
      kind: "quote";
      text: string;
      work: { type: "book" | "podcast"; title: string; author: string | null };
      note: string | null;
    };

/** A new or removed item, as the changes view lists it. */
export interface ChangeEntry {
  itemId: string;
  /** A concept's term, or a quote's first words. */
  headline: string;
  content: ItemContent | null;
}

/** One field's old or new value, in the words the changes view shows; null when absent. */
export interface FieldValue {
  text: string;
  /** The value is Markdown (FEED-8), such as an explanation. */
  markdown: boolean;
}

/** A changed field, with its old and new value (UPD-8). */
export interface FieldEntry {
  field: string;
  before: FieldValue | null;
  after: FieldValue | null;
}

/** A changed item (UPD-8 to UPD-10). */
export interface ChangedEntry extends ChangeEntry {
  fields: FieldEntry[];
  policy: { before: string; after: string } | null;
  /** UPD-9 */
  big: boolean;
  /** Whether **Start over** is offered: its content changed, and the user has a card (UPD-10). */
  canStartOver: boolean;
  /** The skill a reset starts over, with the item's new revision (UPD-11). */
  skillId: string;
  revision: string;
}

/** What a source's update brings, item by item (UPD-22). */
export interface SourceChanges {
  feedId: string;
  /** The accepted copy the comparison started from (UPD-12). */
  fromVersionId: string;
  /** The version the user accepts. */
  toVersionId: string;
  added: ChangeEntry[];
  changed: ChangedEntry[];
  removed: ChangeEntry[];
}

function headlineOf(item: ItemRow): string {
  const concept = conceptContent(item);
  if (concept) return concept.term;
  const quote = quoteContent(item);
  if (quote) return markdownText(quote.text);
  return item.itemId;
}

function contentOf(item: ItemRow): ItemContent | null {
  const concept = conceptContent(item);
  if (concept) return { kind: "concept", body: concept.body };
  const quote = quoteContent(item);
  return quote ? { kind: "quote", ...quote } : null;
}

function entry(item: ItemRow): ChangeEntry {
  return { itemId: item.itemId, headline: headlineOf(item), content: contentOf(item) };
}

/** The fields whose values are Markdown (FEED-8). */
const MARKDOWN_FIELDS = new Set(["body", "text", "note"]);

/** A field's value in words: text as it is, a quote's work as "Walden, Henry David Thoreau". */
function fieldValue(field: string, value: unknown): FieldValue | null {
  if (value === undefined || value === null) return null;
  if (typeof value === "string") return { text: value, markdown: MARKDOWN_FIELDS.has(field) };
  if (typeof value === "object" && "title" in value) {
    const { title, author } = value as { title: unknown; author?: unknown };
    const parts = [title, author].filter((part): part is string => typeof part === "string");
    return { text: parts.join(", "), markdown: false };
  }
  return { text: JSON.stringify(value), markdown: false };
}

/**
 * Compares the accepted copy on the device with `newest` (UPD-5, UPD-8,
 * UPD-9), with the user's cards deciding big changes and **Start over**.
 */
export function describeChanges(
  feedId: string,
  fromVersionId: string,
  toVersionId: string,
  accepted: readonly ItemRow[],
  newest: readonly ItemRow[],
  cardIds: ReadonlySet<string>,
): SourceChanges {
  const comparison = compareVersions(accepted.map(versionItem), newest.map(versionItem));
  const byId = (rows: readonly ItemRow[]) => new Map(rows.map((row) => [row.itemId, row]));
  const before = byId(accepted);
  const after = byId(newest);
  const row = (rows: Map<string, ItemRow>, id: string) => {
    const found = rows.get(id);
    if (!found) throw new Error(`item ${id} is missing`);
    return found;
  };
  return {
    feedId,
    fromVersionId,
    toVersionId,
    added: comparison.added.map((item) => entry(row(after, item.id))),
    removed: comparison.removed.map((item) => entry(row(before, item.id))),
    changed: comparison.changed.map((change) => {
      const now = row(after, change.after.id);
      // The card belongs to the skill the user learned the item with.
      const skillId = skillOf(row(before, change.before.id));
      const hasCard = cardIds.has(skillId);
      return {
        ...entry(now),
        fields: change.fields.map(({ field, before: old, after: next }) => ({
          field,
          before: fieldValue(field, old),
          after: fieldValue(field, next),
        })),
        policy: change.policy ?? null,
        big: isBigChange(change, hasCard),
        canStartOver: change.fields.length > 0 && hasCard,
        skillId,
        revision: now.revision,
      };
    }),
  };
}

/**
 * Reads the update waiting for a source (UPD-22): its newest version's items
 * from the backend, compared with the accepted copy on the device. Needs a
 * connection; null when the source has no update.
 */
export async function loadChanges(
  feedId: string,
  api: SourcesApi = dataApi,
  db: DeviceDb = deviceDb(),
): Promise<SourceChanges | null> {
  const source = await db.sources.get(feedId);
  if (!source?.update) return null;
  const [accepted, newest, cardIds] = await Promise.all([
    db.items.where("feedId").equals(feedId).toArray(),
    allItems(api, feedId, source.update.versionId),
    db.cards.toCollection().primaryKeys(),
  ]);
  return describeChanges(
    feedId,
    source.versionId,
    source.update.versionId,
    accepted,
    newest,
    new Set(cardIds),
  );
}

/** The items **Start over** is on for at first: the big changes (UPD-10). */
export function startOverByDefault(changes: SourceChanges): Set<string> {
  return new Set(changes.changed.filter((item) => item.big).map((item) => item.itemId));
}

/** What accepting needs from the backend, as the user. */
export interface AcceptApi {
  /**
   * Sets the accepted version only if the subscription still accepts `from`,
   * with the update's date and counts (UPD-12, UPD-13). Resolves to whether
   * it changed the subscription.
   */
  accept(
    feedId: string,
    from: string,
    to: string,
    counts: { added: number; changed: number; removed: number },
    at: Date,
  ): Promise<boolean>;
}

export const acceptApi: AcceptApi = {
  async accept(feedId, from, to, counts, at) {
    const { data, error } = await backend()
      .from("subscriptions")
      .update({
        accepted_version_id: to,
        updated_at: at.toISOString(),
        updated_new: counts.added,
        updated_changed: counts.changed,
        updated_removed: counts.removed,
      })
      .eq("feed_id", feedId)
      .eq("accepted_version_id", from)
      .select("feed_id");
    if (error) throw new Error(error.message);
    return Array.isArray(data) && data.length > 0;
  },
};

/**
 * Accepts an update (UPD-12): sets the accepted version if the subscription
 * still accepts the copy the changes were compared from, then starts over
 * the items in `startOver` that offer it (UPD-11) and saves the resets to
 * the account (SYNC-8), then reads the
 * subscriptions, which downloads the version (DEV-5). Resolves to whether
 * it was accepted; if another device accepted something else meanwhile,
 * nothing changes but the next read. Rejects when the backend can't be reached.
 */
export async function acceptUpdate(
  changes: SourceChanges,
  startOver: ReadonlySet<string>,
  now: Date = new Date(),
  api: AcceptApi = acceptApi,
  db: DeviceDb = deviceDb(),
  read: () => Promise<unknown> = syncSources,
  save: () => Promise<void> = syncEventsNow,
): Promise<boolean> {
  const counts = {
    added: changes.added.length,
    changed: changes.changed.length,
    removed: changes.removed.length,
  };
  const accepted = await api.accept(
    changes.feedId,
    changes.fromVersionId,
    changes.toVersionId,
    counts,
    now,
  );
  if (accepted) {
    const resets = changes.changed
      .filter((item) => item.canStartOver && startOver.has(item.itemId))
      .map(({ skillId, revision }) => ({ skillId, revision }));
    if (resets.length > 0) {
      await recordResets(resets, now, db);
      // The resets go up at once, like a run of answers (SYNC-8).
      void save();
    }
  }
  await read().catch(() => {
    // The next start, visit or "online" event reads them.
  });
  return accepted;
}

/** Puts off the updates waiting now, on this device only (UPD-20). */
export async function putOff(db: DeviceDb = deviceDb()): Promise<void> {
  await db.transaction("rw", db.sources, async () => {
    await db.sources.toCollection().modify((source) => {
      if (source.update) source.laterVersionId = source.update.versionId;
    });
  });
}
