import { useState } from "react";
import { type Selection, summary, toggled, withAll } from "@/lib/selection";
import { browseRows } from "@/lib/source-items";
import { wordRow } from "@/lib/source-items.sample";
import { SelectItemsCard } from "./select-items-card";

export default { title: "Components / Select items" };

const noop = () => {};
const { rows, counts } = browseRows(
  Array.from({ length: 6 }, (_, i) => wordRow(i)),
  new Map(),
);

function Story({ busy = false }: { busy?: boolean }) {
  const [selected, setSelected] = useState<Selection>(new Set(["word-1", "word-2"]));
  const own = summary(selected, rows, rows);
  return (
    <div className="max-w-lg">
      <SelectItemsCard
        text=""
        state="all"
        counts={{ ...counts, neverAsked: 0, all: rows.length }}
        rows={rows}
        limit={4}
        selected={selected}
        hidden={own.hidden}
        all={own.all}
        busy={busy}
        onText={noop}
        onState={noop}
        onMore={noop}
        onToggle={(id) => setSelected((before) => toggled(before, id, [id], null))}
        onSelectAll={() => setSelected(withAll(selected, rows))}
        onClear={() => setSelected(new Set())}
      />
    </div>
  );
}

/** Two of six words are selected (SRC-42, SRC-44). */
export const Selecting = () => <Story />;

/** Their change is being stored: nothing can be changed meanwhile (SRC-46). */
export const Busy = () => <Story busy />;
