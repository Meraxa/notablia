import { List, ListRow, ListRowButton } from "./list";

const noop = () => {};

export default { title: "Components / List" };

export const Sources = () => (
  <div className="max-w-sm">
    <List>
      <ListRow title="How notablia works" detail="12 items" />
      <ListRow title="Security notes" detail="48 items" />
    </List>
  </div>
);

export const LongTitle = () => (
  <div className="max-w-sm">
    <List>
      <ListRow
        title="A rather long feed title that needs two lines on a phone"
        detail="1,284 items"
      />
      <ListRow title="Short" detail="1 item" />
    </List>
  </div>
);

/** Rows that open their source, with what is going on with each (SRC-20). */
export const Buttons = () => (
  <div className="max-w-sm">
    <List>
      <ListRowButton title="How notablia works" detail="19 items" onSelect={noop} />
      <ListRowButton title="Security notes" detail="48 items · Paused" onSelect={noop} />
      <ListRowButton
        title="A rather long feed title that needs two lines on a phone"
        detail="1,284 items"
        onSelect={noop}
      />
    </List>
  </div>
);

/** Rows with a description, such as the catalog of common feeds; offline they can't be selected (CF-4, CF-6). */
export const WithDescriptions = () => (
  <div className="max-w-sm">
    <List>
      <ListRowButton
        title="How notablia works"
        description="Spaced repetition, sources, ratings and sessions: how notablia works, in short items."
        detail="Added"
        onSelect={noop}
      />
      <ListRowButton
        title="Web security basics"
        description="The ten most critical risks to web applications, and how to prevent each one."
        detail="20 items"
        onSelect={noop}
      />
      <ListRowButton
        title="Offline"
        description="A row that can't be selected without a connection."
        detail="12 items"
        disabled
        onSelect={noop}
      />
    </List>
  </div>
);
