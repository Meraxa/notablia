import { Card } from "./card";
import { Markdown } from "./markdown";

export default { title: "Components / Markdown" };

function story(body: string) {
  return () => (
    <div className="max-w-lg">
      <Card>
        <Markdown>{body}</Markdown>
      </Card>
    </div>
  );
}

/** Paragraphs, emphasis, strong emphasis, inline code and a line break (FEED-8). */
export const Text = story(
  "Reviewing something **just before you would forget it**, at intervals that grow each time you *remember* it.\n\nA card's ID is `feed/item/recall`.  \nIt never changes.",
);

/** Bulleted and numbered lists (FEED-8). */
export const Lists = story(
  "How well you remembered a card:\n\n- **Again**: forgot\n- **Hard**: with effort\n- **Good**: after a moment\n- **Easy**: at once\n\nThen:\n\n3. Rate it\n4. See the next card",
);

/** A code block keeps its whitespace and wraps instead of scrolling (FEED-8). */
export const Code = story(
  "Add it by its address, for example:\n\n```\nhttps://docs.notablia.dev/sample/learn.json?with=a-rather-long-query-string-that-has-to-wrap\n\nif (due) {\n  show(card);\n}\n```",
);

/** A block quote (FEED-8). */
export const Quote = story(
  "> The effort of recalling is what makes a memory last.\n\nFrom the guide.",
);

/** An https link inside a sentence opens in a new tab; others show as text (FEED-10). */
export const Links = story(
  "Read [Scheduling](https://docs.notablia.dev/architecture/scheduling/) for the details. An [http link](http://example.com/) and a [script](javascript:alert(1)) show as text.",
);

/** HTML, images, headings and tables show as their text (FEED-9). */
export const PlainText = story(
  '# A heading\n\nA <b onclick="alert(1)">bold</b> word and ![a diagram](https://example.com/d.png).\n\n| a | b |\n| - | - |\n| 1 | 2 |',
);
