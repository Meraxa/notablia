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

const episode = {
  source: "Podcast notes",
  text: "You don't remember what you read. You remember **what you recall**.",
  work: { type: "podcast", title: "Episode 12: Why we forget", author: "Learning well" },
  note: null,
  url,
} as const;
const noop = () => {};

/** With its clip (QUO-9). */
export const Clip = () => (
  <div className="grid max-w-lg">
    <QuoteCard {...episode} clip={{ playing: false, onPlay: noop, onStop: noop }} />
  </div>
);

/** The phrase was typed, and is marked in the quote (QUO-7). */
export const Right = () => (
  <div className="grid max-w-lg">
    <QuoteCard
      {...episode}
      marked="what you recall"
      outcome={{ ask: "phrase", right: true, given: "what you recall" }}
    />
  </div>
);

/** Another episode was chosen. */
export const NotQuite = () => (
  <div className="grid max-w-lg">
    <QuoteCard
      {...episode}
      outcome={{ ask: "work", right: false, given: "Episode 9: Attention" }}
      clip={{ playing: true, onPlay: noop, onStop: noop }}
    />
  </div>
);
