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

/** A table with a header row and aligned columns; long cells wrap instead of scrolling (FEED-8). */
export const Table = story(
  "Undo things in git:\n\n| Command | Does | Safe after a push |\n| :--- | :--- | :---: |\n| `git restore <file>` | Discard changes in a file | yes |\n| `git reset --soft HEAD~1` | Undo the last commit, keep its changes staged | no |\n| `git revert <commit>` | Undo a pushed commit with a new commit | yes |\n| `git commit --amend` | Change the last commit | no |",
);

/** A table whose short columns keep their words whole next to a long one. */
export const TableShortColumns = story(
  "| Rating | Key | Choose it when |\n| --- | --- | --- |\n| **Again** | 1 | You forgot |\n| **Hard** | 2 | You remembered with real effort |\n| **Good** | 3 | You remembered after a moment's thought |\n| **Easy** | 4 | You knew it at once |",
);

/** HTML, images and headings show as their text (FEED-9). */
export const PlainText = story(
  '# A heading\n\nA <b onclick="alert(1)">bold</b> word and ![a diagram](https://example.com/d.png).',
);
