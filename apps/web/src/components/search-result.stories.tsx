import type { ShownContent } from "@/kinds";
import { Card } from "./card";
import { ItemActions } from "./item-actions";
import { PRINT_ALT, PRINT_PICTURE, WORD_PICTURE } from "./picture.sample";
import { SearchResult } from "./search-result";

export default { title: "Components / Search result" };

const cheatSheet: ShownContent = {
  kind: "concept",
  accept: [],
  image: null,
  body: "| Command | Does |\n| --- | --- |\n| `git restore <file>` | Discard changes in a file |\n| `git reset --soft HEAD~1` | Undo the last commit, keep its changes staged |\n| `git revert <commit>` | Undo a pushed commit with a new commit |",
};

const word: ShownContent = {
  kind: "vocab",
  word: {
    word: "thorough",
    translation: "gründlich",
    language: "en",
    translationLanguage: "de",
    accept: [],
    example: "He gave the draft a **thorough** read.",
    exampleTranslation: "Er hat den Entwurf **gründlich** gelesen.",
    note: null,
    sound: null,
    image: null,
  },
};

const quote: ShownContent = {
  kind: "quote",
  text: "Everywhere means nowhere. When a person spends all his time in foreign travel, he ends by having many acquaintances, but no friends.",
  work: { type: "book", title: "Moral Letters to Lucilius", author: "Seneca" },
  note: "Letter 2. A few sources read well beat many skimmed.",
  phrase: null,
  clip: null,
};

const url = "https://docs.notablia.dev/guide/content/reference-items/";

function Story(props: Parameters<typeof SearchResult>[0]) {
  return (
    <div className="max-w-md">
      <Card>
        <SearchResult {...props} />
      </Card>
    </div>
  );
}

/** A reference item, closed. */
export const Closed = () => (
  <Story
    headline="git: undo things"
    source="Security notes"
    policy="reference"
    content={cheatSheet}
    status={[{ id: "item", text: "For reference, never in sessions" }]}
    url={url}
  />
);

/** A reference item, opened: its table, status and Open in source. */
export const OpenReference = () => (
  <Story
    headline="git: undo things"
    source="Security notes"
    policy="reference"
    content={cheatSheet}
    status={[{ id: "item", text: "For reference, never in sessions" }]}
    url={url}
  />
);

/** An item to memorize, opened, with when it comes back. */
export const OpenMemorize = () => (
  <Story
    headline="Spaced repetition"
    source="How notablia works"
    policy="memorize"
    content={{
      kind: "concept",
      accept: [],
      image: null,
      body: "Reviewing something **just before you would forget it**, at intervals that grow each time you remember it.",
    }}
    status={[{ id: "item", text: "Next review in 8 days" }]}
    url={null}
  />
);

/** A word, opened, with where each direction stands (SEARCH-13). */
export const OpenWord = () => (
  <Story
    headline="thorough"
    source="English vocabulary"
    policy="memorize"
    content={word}
    status={[
      { id: "understand", text: "English to German: Next review in 8 days" },
      { id: "produce", text: "German to English: New, not learned yet" },
    ]}
    url={null}
  />
);

/** A marked word has one status and can be taken back (SCH-31). */
export const MarkedWord = () => (
  <Story
    headline="thorough"
    source="English vocabulary"
    policy="memorize"
    content={word}
    status={[{ id: "item", text: "Never asked again" }]}
    actions={<ItemActions status={[]} marked onMark={() => Promise.resolve()} />}
    url={null}
  />
);

/** A word with a sound on the device, opened: Play (VOC-17). */
export const OpenWordWithSound = () => (
  <Story
    headline="thorough"
    source="English vocabulary"
    policy="memorize"
    content={word}
    status={[
      { id: "understand", text: "English to German: Next review in 8 days" },
      { id: "produce", text: "German to English: New, not learned yet" },
    ]}
    url={null}
    onPlay={() => {}}
  />
);

/** A quote, opened, with a long headline cut short. */
export const OpenQuote = () => (
  <Story
    headline={quote.kind === "quote" ? quote.text : ""}
    source="How notablia works"
    policy="resurface"
    content={quote}
    status={[{ id: "item", text: "Came back 3 days ago" }]}
    url={url}
  />
);

/** A word with its picture above the translation (VOC-29). */
export const WordWithPicture = () => (
  <Story
    headline="thorough"
    source="English vocabulary"
    policy="memorize"
    content={word}
    status={[{ id: "understand", text: "English to German: Next review in 8 days" }]}
    url={null}
    picture={WORD_PICTURE}
  />
);

/** A concept with its picture above the explanation. */
export const ConceptWithPicture = () => (
  <Story
    headline="The Great Wave off Kanagawa"
    source="Hokusai"
    policy="memorize"
    content={{
      kind: "concept",
      accept: [],
      image: { sha256: "", alt: PRINT_ALT },
      body: "Hokusai's best-known print, from the series *Thirty-Six Views of Mount Fuji*.",
    }}
    status={[{ id: "item", text: "Next review in 8 days" }]}
    url={null}
    picture={PRINT_PICTURE}
  />
);
