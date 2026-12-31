import { SelectionBar } from "./selection-bar";

export default { title: "Components / Selection bar" };

const noop = () => {};

/** Marked and learned items among those selected: the menu has both other actions (SRC-45). */
export const Mixed = () => (
  <div className="flex max-w-lg flex-wrap items-center gap-2">
    <SelectionBar
      state={{ kind: "selected", count: 6250, marked: 40, startable: 306 }}
      failed={false}
      onChange={noop}
    />
  </div>
);

/** What happened, with Undo (SRC-46). */
export const Done = () => (
  <div className="flex max-w-lg flex-wrap items-center gap-2">
    <SelectionBar
      state={{ kind: "done", change: "mark", count: 6250, name: null, onUndo: noop }}
      failed={false}
      onChange={noop}
    />
  </div>
);
