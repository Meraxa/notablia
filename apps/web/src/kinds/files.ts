// The files an item names, as the app reads them (docs/architecture/media.md,
// MEDIA-1). The backend stores a file under its hash, whatever the feed called it.

/** The files an item uses, by their hashes. */
export interface UsedFiles {
  sounds: readonly string[];
  pictures: readonly string[];
}

/** The picture of a concept or of a lesson's text. */
export interface ItemImage {
  sha256: string;
  /** What it shows, for people who can't see it, and until it is on the device (MEDIA-10). */
  alt: string;
}

/** The hash of a media object, or null when the item has none. */
export function fileHash(value: unknown): string | null {
  const sha256 = (value as { sha256?: unknown } | null | undefined)?.sha256;
  return typeof sha256 === "string" ? sha256 : null;
}

/** An image with its description, or null when the item has none. */
export function itemImage(value: unknown): ItemImage | null {
  const sha256 = fileHash(value);
  const alt = (value as { alt?: unknown } | null | undefined)?.alt;
  // One line, as its revision has it (MEDIA-5).
  return sha256 !== null && typeof alt === "string"
    ? { sha256, alt: alt.replace(/\s+/g, " ").trim() }
    : null;
}
