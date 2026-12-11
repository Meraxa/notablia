import { QuoteCard } from "./quote-card";

export default { title: "Components / Quote card" };

const url = "https://docs.notablia.dev/guide/content/resurfacing-quotes/";

/** A book quote with the author's note. */
export const Book = () => (
  <div className="grid max-w-lg">
    <QuoteCard
      source="How notablia works"
      text="As the art of reading (after a certain stage in one's education) is the art of skipping, so the art of being wise is the art of knowing what to overlook."
      work={{ type: "book", title: "The Principles of Psychology", author: "William James" }}
      note="Deciding what *not* to keep is half of note-taking."
      url={url}
    />
  </div>
);

/** A podcast quote without an author, a note or a link. */
export const Podcast = () => (
  <div className="grid max-w-lg">
    <QuoteCard
      source="Podcast notes"
      text="You don't remember what you read. You remember what you recall."
      work={{ type: "podcast", title: "Episode 12: Why we forget", author: null }}
      note={null}
      url={null}
    />
  </div>
);
