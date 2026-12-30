import { WORD_PICTURE } from "@/components/picture.sample";
import { headline, shownContent } from "@/kinds";
import type { ItemRow } from "@/lib/db";
import { ALL_BROWSE_KINDS, wordRow } from "@/lib/source-items.sample";
import { InPanel } from "./in-panel.sample";
import { SourceItemScreen } from "./source-item";

export default { title: "Screens / Source item" };

const noop = () => {};
const position = (id: string) => ALL_BROWSE_KINDS.find(({ itemId }) => itemId === id) ?? wordRow(0);
const quote = position("quote");
const diagram = position("diagram");

function Story({
  item,
  number,
  media = false,
}: {
  item: ItemRow;
  number: number;
  media?: boolean;
}) {
  const line = headline(item);
  const content = shownContent(item);
  if (!line || !content) throw new Error("Missing sample item content");
  const status =
    item.policy === "resurface"
      ? [{ id: "last", text: "Came back 3 days ago" }]
      : item.policy === "reference"
        ? [{ id: "reference", text: "For reference, never in sessions" }]
        : [
            { id: "understand", text: "English to German: Next review in 8 days" },
            { id: "produce", text: "German to English: New, not learned yet" },
          ];
  return (
    <InPanel>
      <SourceItemScreen
        title="A book of things"
        number={number}
        total={384}
        onPrevious={number > 1 ? noop : undefined}
        onNext={number < 384 ? noop : undefined}
        onBack={noop}
        detail={{
          headline: line,
          policy: item.policy as "memorize" | "reference" | "resurface",
          content,
          status,
          url: "https://docs.notablia.dev/guide/sources/browse-items/",
          picture: media && item.kind === "vocab" ? WORD_PICTURE : null,
          onPlay: media && item.kind === "vocab" ? noop : null,
          clip:
            media && item.kind === "quote" ? { playing: false, onPlay: noop, onStop: noop } : null,
        }}
      />
    </InPanel>
  );
}

export const FirstWord = () => <Story item={wordRow(0)} number={1} />;
export const WordWithMedia = () => <Story item={wordRow(0)} number={12} media />;
export const Quote = () => <Story item={quote} number={13} />;
export const QuoteWithClip = () => <Story item={quote} number={13} media />;
export const LastWideDiagram = () => <Story item={diagram} number={384} />;
