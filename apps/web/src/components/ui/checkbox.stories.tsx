import { useState } from "react";
import { Checkbox } from "./checkbox";

export default { title: "UI / Checkbox" };

function Story({ start, busy = false }: { start: boolean; busy?: boolean }) {
  const [on, setOn] = useState(start);
  return (
    <div className="grid max-w-sm px-4">
      <Checkbox checked={on} busy={busy} onToggle={() => setOn((before) => !before)}>
        Threat model
      </Checkbox>
    </div>
  );
}

/** Not selected. */
export const Off = () => <Story start={false} />;

/** Selected. */
export const On = () => <Story start />;

/** Its change is on its way. */
export const Busy = () => <Story start busy />;
