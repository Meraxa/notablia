import { useState } from "react";
import { OptionList } from "./option-list";

export default { title: "UI / Option list" };

const OPTIONS = ["git: undo things", "git: branches", "Undo the last commit"].map((name) => ({
  value: name,
  content: name,
}));

export const Default = () => {
  const [value, setValue] = useState<string | null>(OPTIONS[0]?.value ?? null);
  return (
    <OptionList
      label="Results"
      options={OPTIONS}
      value={value}
      onValueChange={(next) => setValue(next)}
    />
  );
};
