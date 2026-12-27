import type { NoteShown } from "@/kinds";
import { FlipCard } from "./flip-card";
import { COMMAND, COMPARISON, FLOW, LIST } from "./note-content.sample";
import { PRINT_ALT, PRINT_PICTURE } from "./picture.sample";

/** A concept's content, with a picture if it has a description. */
const concept = (body: string, alt?: string): NoteShown => ({
  kind: "concept",
  body,
  image: alt === undefined ? null : { sha256: "", alt },
  accept: [],
});

export default { title: "Components / Flip card" };

const card = {
  source: "How notablia works",
  headline: "Spaced repetition",
  content: concept(
    "Reviewing something **just before you would forget it**, at intervals that grow each time you remember it.",
  ),
  url: "https://docs.notablia.dev/guide/getting-started/what-is-notablia/",
};

/** The term to recall. */
export const Front = () => (
  <div className="grid max-w-xl gap-6">
    <FlipCard {...card} revealed={false} />
  </div>
);

/** Turned over: the explanation and Open in source. */
export const Answer = () => (
  <div className="grid max-w-xl gap-6">
    <FlipCard {...card} revealed />
  </div>
);

/** An item without a page of its own. */
export const WithoutSource = () => (
  <div className="grid max-w-xl gap-6">
    <FlipCard {...card} url={null} revealed />
  </div>
);

/** A long term and a long explanation. */
export const Long = () => (
  <div className="grid max-w-xl gap-6">
    <FlipCard
      source="A source with a rather long title that wraps on a phone"
      headline="Content-Security-Policy frame-ancestors directive"
      content={concept(
        "Says which pages may show this page in a frame:\n\n- `'none'`: no page\n- `'self'`: pages of the same origin\n\nIt replaces `X-Frame-Options`. See [MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Content-Security-Policy/frame-ancestors) for every value.",
      )}
      url="https://example.com/csp"
      revealed
    />
  </div>
);

const print = {
  source: "Hokusai",
  headline: "The Great Wave off Kanagawa",
  content: concept(
    "Hokusai's best-known print, from the series *Thirty-Six Views of Mount Fuji*.",
    PRINT_ALT,
  ),
  url: null,
};

/** With a picture above the explanation. */
export const WithPicture = () => (
  <div className="grid max-w-xl gap-6">
    <FlipCard {...print} picture={PRINT_PICTURE} revealed />
  </div>
);

/** The picture isn't on the device yet: its description (MEDIA-10). */
export const PictureNotThere = () => (
  <div className="grid max-w-xl gap-6">
    <FlipCard {...print} picture={null} revealed />
  </div>
);

/** A command with other forms that are right too, and a note. */
export const Command = () => (
  <div className="grid max-w-xl gap-6">
    <FlipCard source="git" {...COMMAND} url={null} revealed />
  </div>
);

/** A list in an order, each entry with its detail. */
export const List = () => (
  <div className="grid max-w-xl gap-6">
    <FlipCard source="Security" {...LIST} url="https://owasp.org/Top10/" revealed />
  </div>
);

/** A comparison: its sides next to each other. */
export const Comparison = () => (
  <div className="grid max-w-xl gap-6">
    <FlipCard source="Domain-driven design" {...COMPARISON} url={null} revealed />
  </div>
);

/** A diagram, with its note beside it (DIA-13). */
export const Diagram = () => (
  <div className="grid max-w-xl gap-6">
    <FlipCard source="Technical notes" {...FLOW} url="https://example.com" revealed />
  </div>
);
