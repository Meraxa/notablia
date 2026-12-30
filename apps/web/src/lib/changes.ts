// Only the comparison: the package's index also loads the feed check, whose
// schema compiler needs eval, which the app's CSP forbids (APP-9).
import { compareVersions, isBigChange, type VersionItem } from "@notablia/feed/compare";
import { isItemMarked, markedSkills } from "@notablia/scheduler";
import {
  headline,
  isMarkdownField,
  type LessonText,
  type ShownContent,
  shownContent,
  skillsOf,
} from "@/kinds";
import { comparisonStatements } from "@/kinds/comparison";
import { diagramArrows } from "@/kinds/diagram";
import { fileHash, itemImage } from "@/kinds/files";
import { listEntries } from "@/kinds/list";
import { texts } from "@/kinds/read";
import { messages } from "@/messages/en";
import { backend } from "./backend";
import { type DeviceDb, deviceDb, type ItemRow } from "./db";
import { recordResets } from "./device-data";
import { allItems, dataApi, type SourcesApi, syncSources } from "./downloads";
import { syncEventsNow } from "./sync";
import { versionItem } from "./updates";

// Reviewing and accepting an update (docs/architecture/content-updates.md,
// UPD-8 to UPD-16, UPD-21, UPD-22).

/** A new or removed item, as the changes view lists it. */
export interface ChangeEntry {
  itemId: string;
  /** A concept's term, or a quote's first words. */
  headline: string;
  /** What the item shows under its headline, as on its card. */
  content: ShownContent | null;
}

/** One field's old or new value, in the words the changes view shows; null when absent. */
export interface FieldValue {
  text: string;
  /** The value is Markdown (FEED-8), such as an explanation. */
  markdown: boolean;
  /** A command, or several, one on each line. */
  code?: true;
  /** notablia's own words for a value that has none, such as a sound. */
  described?: true;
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
  /** The skills a reset starts over, all of the item's, with its new revision (UPD-11). */
  skillIds: string[];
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

function entry(item: ItemRow): ChangeEntry {
  return {
    itemId: item.itemId,
    headline: headline(item) ?? item.itemId,
    content: shownContent(item),
  };
}

/** The texts of a lesson's `steps`. */
function lessonTexts(steps: unknown): readonly LessonText[] {
  const shown = shownContent({ kind: "lesson", content: { title: "", steps } });
  return shown?.kind === "lesson" ? shown.texts : [];
}

/** A plain text as Markdown that shows it as it is. */
const asMarkdown = (text: string) => text.replace(/[\\`*_{}[\]()#+\-.!|<>~&]/g, "\\$&");

/**
 * A lesson's texts as Markdown, one after another (CRS-7), each picture by its
 * description, since the device has only those of accepted versions (UPD-8,
 * MEDIA-10). A picture that `until` doesn't have is a new one.
 */
export function lessonMarkdown(
  texts: readonly LessonText[],
  until?: readonly LessonText[],
): string {
  const { newStepImage, stepImage } = messages.changes;
  const known = until && new Set(until.map(({ image }) => image?.sha256));
  return texts
    .flatMap(({ body, image }) => {
      if (!image) return [body];
      const words = known && !known.has(image.sha256) ? newStepImage : stepImage;
      return [`*${asMarkdown(words(image.alt))}*`, body];
    })
    .join("\n\n");
}

/** Texts one below the other, as a Markdown list, each with what belongs to it. */
const markdownList = (rows: readonly (readonly [text: string, more: string | null])[]) =>
  rows
    .map(([text, more]) => `- ${asMarkdown(text)}${more === null ? "" : `: *${asMarkdown(more)}*`}`)
    .join("\n");

/** A field of a diagram in words, or null for one that is plain text (UPD-8). */
function diagramField(field: string, value: unknown, type: string): FieldValue | null {
  const m = messages.changes.diagram;
  const described = { markdown: false, described: true } as const;
  switch (field) {
    case "type":
      return { text: m.types[type] ?? type, ...described };
    case "boxes":
      return { text: markdownList(texts(value).map((box) => [box, null])), markdown: true };
    case "arrows":
      return {
        text: markdownList(
          diagramArrows(value).map(({ from, to, text }) => [m.arrow(from, to, text), null]),
        ),
        markdown: true,
      };
    case "hide":
      // Without it, the exercise asks for all of them (DIA-7).
      return value
        ? { text: m.asksFor(texts(value)), markdown: false }
        : { text: m.asksForAll[type] ?? "", ...described };
    default:
      return null;
  }
}

/**
 * A field of an item in words: text as it is, Markdown if the kind
 * says so (FEED-8), a quote's work as "Walden, Henry David Thoreau", a
 * word's other spellings and a comparison's sides as a list, a list's entries
 * and a comparison's statements one below the other, a diagram's parts in words, a lesson's steps as the Markdown of its
 * text steps, each picture by its description. A sound and a picture can't be
 * put in words, so they only say which one it is, or, if only the picture's
 * description changed, show that. `other` is the field's value on the other side.
 */
function fieldValue(
  { kind, content }: Pick<VersionItem, "kind" | "content">,
  field: string,
  value: unknown,
  side: "before" | "after",
  other: unknown,
): FieldValue | null {
  // A list without the field has no order, which is worth saying (UPD-8).
  if (kind === "list" && field === "ordered") {
    const words = messages.changes.ordered;
    return { text: value === true ? words.yes : words.no, markdown: false, described: true };
  }
  if (kind === "diagram") {
    const words = diagramField(field, value, String(content.type));
    if (words) return words;
  }
  if (value === undefined || value === null) return null;
  if (field === "image" && (kind === "vocab" || kind === "concept")) {
    const image = itemImage(value);
    return image && image.sha256 === fileHash(other)
      ? { text: image.alt, markdown: false }
      : { text: messages.changes.image[side], markdown: false, described: true };
  }
  if (kind === "vocab" && field === "sound") {
    return { text: messages.changes.sound[side], markdown: false, described: true };
  }
  if (kind === "quote" && field === "clip") {
    return { text: messages.changes.clip[side], markdown: false, described: true };
  }
  if (kind === "command" && field === "command" && typeof value === "string") {
    return { text: value, markdown: false, code: true };
  }
  if (typeof value === "string") return { text: value, markdown: isMarkdownField(kind, field) };
  if (kind === "lesson" && field === "steps") {
    const until = side === "after" ? lessonTexts(other) : undefined;
    return { text: lessonMarkdown(lessonTexts(value), until), markdown: true };
  }
  if (kind === "list" && field === "entries") {
    const rows = listEntries(value).map(({ text, detail }) => [text, detail] as const);
    return { text: markdownList(rows), markdown: true };
  }
  if (kind === "comparison" && field === "statements") {
    const rows = comparisonStatements(value).map(({ text, side }) => [text, side] as const);
    return { text: markdownList(rows), markdown: true };
  }
  if (kind === "command" && field === "accept") {
    return { text: texts(value).join("\n"), markdown: false, code: true };
  }
  // Other spellings and names, and a comparison's sides. Lists of anything else
  // come from kinds this app doesn't know (KIND-5).
  if (Array.isArray(value) && value.every((entry) => typeof entry === "string")) {
    return { text: value.join(", "), markdown: false };
  }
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
  marked?: ReadonlySet<string>,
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
      // The cards belong to the skills the user learned the item with.
      const skillIds = skillsOf(row(before, change.before.id));
      const hasCard = skillIds.some((skillId) => cardIds.has(skillId));
      return {
        ...entry(now),
        fields: change.fields.map(({ field, before: old, after: next }) => ({
          field,
          before: fieldValue(change.before, field, old, "before", next),
          after: fieldValue(change.after, field, next, "after", old),
        })),
        policy: change.policy ?? null,
        big: !isItemMarked(skillIds, marked) && isBigChange(change, hasCard),
        canStartOver: change.fields.length > 0 && hasCard,
        skillIds,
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
  const [accepted, newest, cardIds, marks] = await Promise.all([
    db.items.where("feedId").equals(feedId).toArray(),
    allItems(api, feedId, source.update.versionId),
    db.cards.toCollection().primaryKeys(),
    db.markEvents.where("skillId").startsWith(`${feedId}/`).toArray(),
  ]);
  return describeChanges(
    feedId,
    source.versionId,
    source.update.versionId,
    accepted,
    newest,
    new Set(cardIds),
    markedSkills(marks),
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
      .flatMap(({ skillIds, revision }) => skillIds.map((skillId) => ({ skillId, revision })));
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
