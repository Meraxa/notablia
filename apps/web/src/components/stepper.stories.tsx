import { useState } from "react";
import { Card } from "./card";
import { Stepper } from "./stepper";

export default { title: "Components / Stepper" };

const SIZE = {
  label: "Cards per session",
  hint: "Cards before a session offers Keep going",
  lessLabel: "Fewer cards per session",
  moreLabel: "More cards per session",
};
const QUOTES = {
  label: "Quotes per day",
  hint: "Quotes that come back each day",
  lessLabel: "Fewer quotes per day",
  moreLabel: "More quotes per day",
};

function Story(props: { texts: typeof SIZE; start: number; min: number; max: number }) {
  const [value, setValue] = useState(props.start);
  return (
    <Card className="max-w-md">
      <div className="grid">
        <Stepper
          {...props.texts}
          value={value}
          min={props.min}
          max={props.max}
          onChange={setValue}
        />
      </div>
    </Card>
  );
}

export const Default = () => <Story texts={SIZE} start={20} min={5} max={100} />;

/** At the lower end, − is off. */
export const AtMinimum = () => <Story texts={QUOTES} start={0} min={0} max={10} />;

/** At the upper end, + is off. */
export const AtMaximum = () => <Story texts={SIZE} start={100} min={5} max={100} />;
