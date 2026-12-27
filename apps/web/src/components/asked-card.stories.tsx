import { useRef } from "react";
import { AskedCard } from "./asked-card";
import { COMPARISON } from "./note-content.sample";
import { Text } from "./text";

export default { title: "Components / Asked card" };

/** The second part of a comparison (EX-9); the question is up to `MatchCard`. */
export const SecondPart = () => {
  const next = useRef<HTMLButtonElement>(null);
  return (
    <div className="grid max-w-xl gap-6">
      <AskedCard
        source="Domain-driven design"
        {...COMPARISON}
        url={null}
        asked={{ part: 2, parts: 2, places: [3, 4, 5], drawn: [4, 3, 5] }}
        outcome={null}
        status=""
        onContinue={() => {}}
        continueRef={next}
      >
        <Text>Which one is this true for?</Text>
      </AskedCard>
    </div>
  );
};
