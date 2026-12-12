import { useState } from "react";
import { Switch } from "./switch";

export default { title: "UI / Switch" };

function Story({ start, disabled = false }: { start: boolean; disabled?: boolean }) {
  const [on, setOn] = useState(start);
  return (
    <div className="px-4">
      <Switch
        aria-label="Update automatically"
        checked={on}
        onCheckedChange={setOn}
        disabled={disabled}
      />
    </div>
  );
}

/** Off. */
export const Off = () => <Story start={false} />;

/** On. */
export const On = () => <Story start={true} />;

/** Disabled, such as offline (SRC-25). */
export const Disabled = () => <Story start={true} disabled />;
