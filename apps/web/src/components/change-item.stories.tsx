import { useState } from "react";
import { ChangeItem } from "./change-item";
import { FieldChange } from "./field-change";
import { Markdown } from "./markdown";

export default { title: "Components / Change item" };

function Story({ start, startOver }: { start: boolean; startOver?: boolean }) {
  const [open, setOpen] = useState(start);
  const [on, setOn] = useState(startOver ?? false);
  return (
    <ul className="grid max-w-md divide-y divide-line px-4">
      <ChangeItem
        headline="Retrievability"
        badge={startOver ? "Big change" : undefined}
        open={open}
        onOpenChange={setOpen}
        startOver={startOver === undefined ? undefined : { checked: on, onCheckedChange: setOn }}
      >
        <FieldChange
          label="Explanation"
          before={{ text: "How likely you are to remember a card right now.", markdown: true }}
          after={{
            text: "The probability of recalling an item at a given moment.",
            markdown: true,
          }}
        />
      </ChangeItem>
      <ChangeItem headline="Keep going" open={false} onOpenChange={() => {}}>
        <Markdown>Starts another session.</Markdown>
      </ChangeItem>
    </ul>
  );
}

/** A big change with Start over on, closed (UPD-10). */
export const BigChange = () => <Story start={false} startOver />;

/** A big change opened in place: Before and Now (UPD-8). */
export const Opened = () => <Story start startOver />;

/** A new item, without Start over. */
export const NewItem = () => <Story start={false} />;
