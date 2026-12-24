import type { SessionItem } from "@/lib/session";
import type { SessionCard, SessionQuote } from "@/screens/session";

// An item of a session or a lesson, as the screens show it.

/** A card to recall: a concept, or a word in one direction. */
export function cardOf(item: Exclude<SessionItem, { kind: "quote" }>): SessionCard {
  const { source, url } = item;
  return item.kind === "concept"
    ? { kind: "concept", source, term: item.term, body: item.body, url }
    : { kind: "word", source, direction: item.direction, word: item.word, url };
}

export function quoteOf(item: SessionItem & { kind: "quote" }): SessionQuote {
  return { source: item.source, text: item.text, work: item.work, note: item.note, url: item.url };
}
