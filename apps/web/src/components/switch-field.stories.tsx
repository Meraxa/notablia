import { useState } from "react";
import { SwitchField } from "./switch-field";

export default { title: "Components / Switch field" };

function Story({ start, disabled = false }: { start: boolean; disabled?: boolean }) {
  const [on, setOn] = useState(start);
  return (
    <div className="max-w-md px-4">
      <SwitchField
        label="Update automatically"
        hint="New versions are accepted without asking. Progress is always kept."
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

/** Busy while its change is on its way: it keeps the focus and ignores more. */
export const Busy = () => (
  <div className="max-w-md px-4">
    <SwitchField
      label="Update automatically"
      hint="New versions are accepted without asking. Progress is always kept."
      checked
      onCheckedChange={() => {}}
      busy
    />
  </div>
);

/** Disabled, such as offline (SRC-25). */
export const Disabled = () => <Story start={false} disabled />;
