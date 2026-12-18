import { useState } from "react";
import { SegmentedControl } from "./segmented-control";

export default { title: "UI / Segmented control" };

const OPTIONS = [
  { value: "all", label: "All" },
  { value: "study", label: "Lessons" },
  { value: "memorize", label: "Cards" },
  { value: "resurface", label: "Quotes" },
  { value: "reference", label: "Reference" },
] as const;

function Story({ start }: { start: (typeof OPTIONS)[number]["value"] }) {
  const [value, setValue] = useState(start);
  return (
    <div className="max-w-md">
      <SegmentedControl label="Policy" options={OPTIONS} value={value} onValueChange={setValue} />
    </div>
  );
}

/** The first choice is chosen. */
export const First = () => <Story start="all" />;

/** Another choice is chosen. */
export const Other = () => <Story start="reference" />;
