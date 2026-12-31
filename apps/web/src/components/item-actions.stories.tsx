import { ItemActions } from "./item-actions";

export default { title: "Components / Item actions" };

const done = () => Promise.resolve();

/** Below the status of an item in Search (SCH-31). */
export const NotMarked = () => <ItemActions status={[]} marked={false} onMark={done} />;

/** A marked item in Search. */
export const Marked = () => <ItemActions status={[]} marked onMark={done} />;

/** In the source's panel, for an item with a card (SRC-40). */
export const WithStartOver = () => (
  <div className="max-w-sm">
    <ItemActions
      status={[]}
      marked={false}
      onMark={done}
      startOver={{
        loss: { name: "thorough", items: 1, schedules: 1, marks: 0 },
        onStartOver: done,
      }}
    />
  </div>
);
