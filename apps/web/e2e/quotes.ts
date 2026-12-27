import { type FeedItem, revision } from "@notablia/feed";
import { uuidv7, wayToPractise } from "@notablia/scheduler";
import type { Upload } from "./guide/month";
import { sha256 } from "./repository";

// Quotes of which three come back today, each with a question (QUO-1): the
// guide shows them, and an end-to-end test answers them.

const DAY = 24 * 60 * 60_000;

type Work = { type: "book" | "podcast"; title: string; author: string };
const quote = <More extends { note?: string; phrase?: string }>(
  id: string,
  text: string,
  work: Work,
  more: More,
) => ({
  id,
  kind: "quote" as const,
  policy: "resurface" as const,
  text,
  work,
  ...more,
});
const book = (title: string, author: string): Work => ({ type: "book", title, author });

/** "Which book is this from?" */
export const WALDEN = quote(
  "walden/detail",
  "Our life is frittered away by detail.",
  book("Walden", "Henry David Thoreau"),
  { note: "Good to remember when a list of tasks grows." },
);
/** "What is missing?" */
export const WISE = quote(
  "psychology/overlook",
  "As the art of reading (after a certain stage in one's education) is the art of skipping, so the art of being wise is the art of knowing what to overlook.",
  book("The Principles of Psychology", "William James"),
  { note: "Deciding what *not* to keep is half of note-taking.", phrase: "what to overlook" },
);
/** The same question, and then a clip. */
export const RECALL = quote(
  "episodes/recall",
  "You don't remember what you read. You remember what you recall.",
  { type: "podcast", title: "Why we forget", author: "Learning well" },
  { phrase: "what you recall" },
);
/** Seen yesterday, so they only stand among the books to choose from (RES-2). */
const SEEN = [
  quote(
    "meditations/begin",
    "The soul becomes dyed with the color of its thoughts.",
    book("Meditations", "Marcus Aurelius"),
    {},
  ),
  quote(
    "letters/everywhere",
    "Everywhere means nowhere.",
    book("Moral Letters to Lucilius", "Seneca"),
    {},
  ),
];

/** The source, with `clip` as the sound of its podcast quote. */
export const quotesFeed = (clip: Uint8Array) => ({
  format: 1,
  source: { title: "Things worth meeting again", language: "en" },
  items: [
    WALDEN,
    WISE,
    { ...RECALL, clip: { src: "clips/recall.webm", sha256: sha256(clip) } },
    ...SEEN,
  ],
});

/** Feedback on every quote, so that the three come back today, each with its question. */
export async function quoteFeedback(
  feedId: string,
  feed: ReturnType<typeof quotesFeed>,
): Promise<Upload[]> {
  const ways: Record<string, readonly [[string, ...string[]], string]> = {
    [WALDEN.id]: [["read", "work"], "work"],
    [WISE.id]: [["read", "work", "phrase"], "phrase"],
    [RECALL.id]: [["read", "phrase"], "phrase"],
  };
  const uploads: Upload[] = [];
  for (const item of feed.items) {
    const skillId = `${feedId}/${item.id}/resurface`;
    const [drawn, way] = ways[item.id] ?? [["read"], "read"];
    let count = 1;
    while (wayToPractise(skillId, count, drawn as [string, ...string[]]) !== way) count++;
    const itemRevision = await revision(item as Omit<FeedItem, "revision">);
    for (let left = count; left > 0; left--) {
      const at = new Date(Date.now() - (item.id in ways ? 10 * left : left) * DAY);
      uploads.push({
        id: uuidv7(at),
        kind: "resurface",
        skill_id: skillId,
        revision: itemRevision,
        rating: null,
        feedback: "fine",
        shown_at: new Date(at.getTime() - 8000).toISOString(),
        answered_at: at.toISOString(),
        utc_offset: 0 - at.getTimezoneOffset(),
      });
    }
  }
  return uploads;
}
