import { List, ListRow } from "./list";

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
