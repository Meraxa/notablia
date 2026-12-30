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

/** Items to learn, with their state or kind, also beside long texts (SRC-29). */
export const Content = () => (
  <div className="max-w-sm">
    <List>
      <ListRowButton
        content
        title="thorough"
        titleLang="en"
        description={<span lang="de">gründlich</span>}
        detail="Not started"
        onSelect={noop}
      />
      <ListRowButton
        content
        title="to put something off"
        titleLang="en"
        description={
          <span lang="de">
            etwas aufschieben, verschieben, auf einen späteren Zeitpunkt verlegen, zum Beispiel
            einen Termin, eine Entscheidung, eine unangenehme Aufgabe
          </span>
        }
        detail="Learning"
        onSelect={noop}
      />
      <ListRowButton
        content
        title="The best time to read a book again is when you believe that you know what it says. The second best time is when you notice that you don't."
        detail="Quote"
        onSelect={noop}
      />
      <ListRowButton
        content
        title="Donaudampfschifffahrtsgesellschaftskapitänsmütze"
        titleLang="de"
        description={<span lang="en">a Danube steamship company captain's hat</span>}
        detail="Known"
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
