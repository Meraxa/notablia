import type { SessionItem } from "@/lib/session";
import type { WordPlayer } from "@/lib/sound";
import type { SessionCard, SessionQuote } from "@/screens/session";

// An item of a session or a lesson, as the screens show it.

/** A card to recall: a concept, or a word in one direction, which `play` plays (VOC-17). */
export function cardOf(
  item: Exclude<SessionItem, { kind: "quote" }>,
  play: WordPlayer,
): SessionCard {
  const { source, url } = item;
  return item.kind === "concept"
    ? { kind: "concept", source, term: item.term, body: item.body, url }
    : {
        kind: "word",
        source,
        direction: item.direction,
        word: item.word,
        url,
        onPlay: play(item.word),
      };
}

export function quoteOf(item: SessionItem & { kind: "quote" }): SessionQuote {
  return { source: item.source, text: item.text, work: item.work, note: item.note, url: item.url };
}
