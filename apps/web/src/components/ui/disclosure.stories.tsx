import { useState } from "react";
import { Disclosure } from "./disclosure";

export default { title: "UI / Disclosure" };

function Story({ start }: { start: boolean }) {
  const [open, setOpen] = useState(start);
  return (
    <div className="max-w-md px-4">
      <Disclosure
        open={open}
        onOpenChange={setOpen}
        summary={<span className="font-semibold text-foreground">git: undo things</span>}
      >
        <p className="text-foreground">What opens below the button.</p>
      </Disclosure>
    </div>
  );
}

/** Closed. */
export const Closed = () => <Story start={false} />;

/** Open. */
export const Open = () => <Story start={true} />;
