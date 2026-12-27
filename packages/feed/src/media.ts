// Media objects: how an item names an image or a sound.
// docs/architecture/media.md, "The media object" (MEDIA-1, MEDIA-2, MEDIA-5)
import { normalizeTerm } from "./normalize.ts";

export interface MediaObject {
  /** An https address, or a path relative to the feed's. */
  src: string;
  /** The SHA-256 of the file's bytes, as 64 lowercase hex digits. It names the file. */
  sha256: string;
}

/** An image with its description, for people who can't see it. */
export interface ImageObject extends MediaObject {
  /** What the image shows. Plain text. */
  alt: string;
}

/** A file an item uses, with where the item names it, such as `sound` or `steps[0].image`. */
export interface UsedFile {
  field: string;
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

/** An image as a revision's content stores it. */
export function storedImage(image: ImageObject): ImageObject {
  return { ...storedMedia(image), alt: image.alt };
}

/**
 * How an image takes part in a revision: as a list, so it is never mistaken
 * for a sound, and only when there is one, so items without a picture keep the
 * revision they had before the field existed.
 */
export function imageContent(image: (MediaObject & { alt?: string }) | undefined): string[][] {
  if (!image) return [];
  return [image.alt === undefined ? [image.sha256] : [image.sha256, normalizeTerm(image.alt)]];
}

/** Whether a value is a media object, in a step of a type notablia may not know yet (MEDIA-5). */
export function isMediaObject(value: object): value is MediaObject {
  return (
    "src" in value &&
    typeof value.src === "string" &&
    "sha256" in value &&
    typeof value.sha256 === "string"
  );
}

/** The files these fields of an item name, in this order. */
export function usedFiles(fields: Record<string, MediaObject | undefined>): UsedFile[] {
  return Object.entries(fields).flatMap(([field, file]) =>
    file ? [{ field, sha256: file.sha256 }] : [],
  );
}
