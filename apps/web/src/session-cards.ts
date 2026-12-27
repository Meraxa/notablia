import type { ItemImage, NoteShown } from "@/kinds";
import type { LoadedPicture } from "@/lib/pictures";
import type { SessionItem } from "@/lib/session";
import { clipOf, type SoundPlayer } from "@/lib/sound";
import type { SessionCard, SessionQuote } from "@/screens/session";

// An item of a session or a lesson, as the screens show it.

/** The picture of an item from notes: only a concept can have one. */
const noteImage = (content: NoteShown) => (content.kind === "concept" ? content.image : null);

/** The hash of the picture an item's card shows, or null without one. */
export function pictureOf(item: SessionItem): string | null {
  if (item.kind === "note") return noteImage(item.content)?.sha256 ?? null;
  return item.kind === "vocab" ? item.word.image : null;
}

/** A picture of a concept or a lesson's text, with its description; null without one. */
export function imageOf(image: ItemImage | null, picture: LoadedPicture | null) {
  return image && { picture, alt: image.alt };
}

/** A card to recall: an item from notes, or a word in one direction, which `play` plays (VOC-17). */
export function cardOf(
  item: Exclude<SessionItem, { kind: "quote" }>,
  play: SoundPlayer,
  picture: LoadedPicture | null,
): SessionCard {
  const { source, url } = item;
  return item.kind === "note"
    ? { kind: "note", source, headline: item.headline, content: item.content, picture, url }
    : {
        kind: "word",
        source,
        direction: item.direction,
        word: item.word,
        url,
        onPlay: play(item.word),
        picture,
      };
}

/** A quote in full, with its clip, which `play` plays (QUO-9). */
export function quoteOf(
  { source, text, work, note, url, clip }: SessionItem & { kind: "quote" },
  play: SoundPlayer,
  playing: string | null,
): SessionQuote {
  return { source, text, work, note, url, clip: clipOf(clip, play, playing) };
}
