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

const DAYS = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "1 year" },
] as const;

/** With its name shown above it, as a form field's, such as Expires in (MCP-2). */
export const WithLabel = () => {
  const [value, setValue] = useState<(typeof DAYS)[number]["value"]>("90");
  return (
    <div className="max-w-md">
      <SegmentedControl
        label="Expires in"
        showLabel
        options={DAYS}
        value={value}
        onValueChange={setValue}
      />
    </div>
  );
};
