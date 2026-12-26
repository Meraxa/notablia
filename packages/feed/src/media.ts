// Media objects: how an item names an image or a sound.
// docs/architecture/media.md, "The media object" (MEDIA-1, MEDIA-2, MEDIA-5)

export interface MediaObject {
  /** An https address, or a path relative to the feed's. */
  src: string;
  /** The SHA-256 of the file's bytes, as 64 lowercase hex digits. It names the file. */
  sha256: string;
}

/**
 * A media object as a revision's content stores it. The revision doesn't
 * cover `src` (MEDIA-5), so two feeds share one that keep the file in
 * different places: what is stored names the file in notablia instead.
 */
export function storedMedia({ sha256 }: MediaObject): MediaObject {
  return { src: `media/${sha256}`, sha256 };
}
