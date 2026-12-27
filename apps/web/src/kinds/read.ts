// Reading an item's fields: what the backend stored passed the feed's checks,
// so a value of another type only means the item is broken.

/** A text, or null when the field is missing or no text. */
export const text = (value: unknown): string | null => (typeof value === "string" ? value : null);

/** The texts of a list, such as other spellings; none when the field is missing. */
export const texts = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.filter((entry) => typeof entry === "string") : [];

/** The objects of a list, such as a list's entries. */
export const objects = (value: unknown): readonly Readonly<Record<string, unknown>>[] =>
  Array.isArray(value)
    ? value.filter((entry) => typeof entry === "object" && entry !== null && !Array.isArray(entry))
    : [];
