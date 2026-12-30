import { type ComponentProps, useState } from "react";
import { SEARCH_PAGE } from "@/lib/search";
import { NOTHING, type Selection, summary, toggled, withAll } from "@/lib/selection";
import { type BrowseState, browseRows, filterSourceRows } from "@/lib/source-items";
import { BROWSE_FIXTURE, wordRow } from "@/lib/source-items.sample";
import { InPanel } from "./in-panel.sample";
import { SelectItemsScreen } from "./select-items";

export default { title: "Screens / Select items" };

const noop = () => {};
const words = Array.from({ length: 60 }, (_, i) => wordRow(i));
const data = browseRows(words, new Map());
// Three words have a card, and two of the others are marked.
const rows = data.rows.map((row, i) =>
  i < 3
    ? { ...row, state: "learning" as const, startable: true }
    : i < 5
      ? { ...row, state: "known" as const, marked: true, startable: true }
      : row,
);
const counts = { all: 60, notStarted: 55, learning: 3, known: 2, neverAsked: 2 };
const ids = (...positions: number[]): Selection =>
  new Set(positions.map((position) => `word-${position}`));

type Props = Partial<Pick<ComponentProps<typeof SelectItemsScreen>, "selection" | "asking">> & {
  start?: Selection;
  state?: BrowseState;
  text?: string;
  failed?: boolean;
};

function Story({ start = NOTHING, state = "all", text = "", failed = false, ...fixed }: Props) {
  const [selected, setSelected] = useState(start);
  const [chosen, setChosen] = useState(state);
  const [filter, setFilter] = useState(text);
  const matches = filterSourceRows(rows, BROWSE_FIXTURE, filter, chosen);
  const own = summary(selected, rows, matches);
  return (
    <InPanel>
      <SelectItemsScreen
        source="English vocabulary"
        text={filter}
        state={chosen}
        counts={counts}
        rows={matches}
        limit={SEARCH_PAGE}
        selected={selected}
        hidden={own.hidden}
        all={own.all}
        selection={
          fixed.selection ??
          (own.rows.length > 0
            ? {
                kind: "selected",
                count: own.rows.length,
                marked: own.marked,
                startable: own.startable,
              }
            : { kind: "none" })
        }
        failed={failed}
        asking={fixed.asking ?? null}
        onAskingChange={noop}
        onStartOver={noop}
        onChange={noop}
        onText={setFilter}
        onState={setChosen}
        onMore={noop}
        onToggle={(id) => setSelected((before) => toggled(before, id, [id], null))}
        onSelectAll={() => setSelected(withAll(selected, matches))}
        onClear={() => setSelected(NOTHING)}
        onBack={noop}
      />
    </InPanel>
  );
}

/** Nothing is selected yet (SRC-41). */
export const Nothing = () => <Story />;

/** New words alone can only be marked (SRC-45). */
export const NewWords = () => <Story start={ids(6, 7, 8)} state="notStarted" />;

/** With words that have a card or a mark, there are more actions. */
export const Mixed = () => <Story start={ids(1, 3, 6, 7)} />;

/** Every selected word is marked: the button takes them back. */
export const AllMarked = () => <Story start={ids(3, 4)} state="neverAsked" />;

/** Some selected words don't match the filter (SRC-43). */
export const Hidden = () => <Story start={ids(1, 6, 7, 21)} text="word 2" />;

/** The change is being stored (SRC-46). */
export const Saving = () => (
  <Story start={ids(1, 6, 7)} selection={{ kind: "saving", count: 6250 }} />
);

/** What an action did, with Undo. */
export const Done = () => (
  <Story selection={{ kind: "done", change: "mark", count: 23, name: null, onUndo: noop }} />
);

/** A single word is named, in its language. */
export const DoneWithOne = () => (
  <Story
    selection={{
      kind: "done",
      change: "mark",
      count: 1,
      name: { text: "thorough", lang: "en" },
      onUndo: noop,
    }}
  />
);

/** Starting over can't be taken back. */
export const StartedOver = () => (
  <Story selection={{ kind: "done", change: "reset", count: 18, name: null, onUndo: null }} />
);

/** It couldn't be stored: the selection stays (DEV-15). */
export const NotStored = () => <Story start={ids(1, 6, 7)} failed />;

/** The question before a selection starts over (SCH-33). */
export const Asking = () => (
  <Story start={ids(1, 3, 6)} asking={{ name: null, items: 2, schedules: 1, marks: 1 }} />
);
