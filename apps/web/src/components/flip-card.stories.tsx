import { FlipCard } from "./flip-card";

export default { title: "Components / Flip card" };

const card = {
  source: "How notablia works",
  term: "Spaced repetition",
  body: "Reviewing something **just before you would forget it**, at intervals that grow each time you remember it.",
  url: "https://docs.notablia.dev/guide/getting-started/what-is-notablia/",
};

/** The term to recall. */
export const Front = () => (
  <div className="flex max-w-lg">
    <FlipCard {...card} revealed={false} />
  </div>
);

/** Turned over: the explanation and Open in source. */
export const Answer = () => (
  <div className="flex max-w-lg">
    <FlipCard {...card} revealed />
  </div>
);

/** An item without a page of its own. */
export const WithoutSource = () => (
  <div className="flex max-w-lg">
    <FlipCard {...card} url={null} revealed />
  </div>
);

/** A long term and a long explanation. */
export const Long = () => (
  <div className="flex max-w-lg">
    <FlipCard
      source="A source with a rather long title that wraps on a phone"
      term="Content-Security-Policy frame-ancestors directive"
      body={
        "Says which pages may show this page in a frame:\n\n- `'none'`: no page\n- `'self'`: pages of the same origin\n\nIt replaces `X-Frame-Options`. See [MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Content-Security-Policy/frame-ancestors) for every value."
      }
      url="https://example.com/csp"
      revealed
    />
  </div>
);
