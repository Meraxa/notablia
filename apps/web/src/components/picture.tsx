import type { LoadedPicture } from "@/lib/pictures";

type PictureProps = {
  /** Null while the picture isn't on the device; undefined while it is read. */
  picture: LoadedPicture | null | undefined;
  /**
   * What it shows, which also stands in its place while it isn't on the
   * device (MEDIA-10). Empty for a word's, whose translation says the same (VOC-29).
   */
  alt: string;
  /** How high it can be (MEDIA-16): with a word, on a typing card, or with a text. */
  size: "word" | "small" | "large";
};

/** The highest a picture can be, in pixels: 12, 6 and 20rem. */
const MAX_HEIGHT = { word: 192, small: 96, large: 320 };

/**
 * An item's picture from the device (MEDIA-16): whole, never larger than its
 * file, and at most as wide as what it stands in. It gets its size from its
 * attributes, not from its file, which the browser reads only after it drew
 * the card, so nothing around it moves.
 */
export function Picture({ picture, alt, size }: PictureProps) {
  if (picture) {
    const scale = Math.min(1, MAX_HEIGHT[size] / picture.height);
    return (
      <img
        src={picture.url}
        width={Math.round(picture.width * scale)}
        height={Math.round(picture.height * scale)}
        alt={alt}
        className="h-auto max-w-full rounded-md"
      />
    );
  }
  if (picture === undefined || !alt) return null;
  return (
    <p className="rounded-sm bg-accent-2-soft px-3 py-2 text-sm text-foreground wrap-anywhere">
      {alt}
    </p>
  );
}
