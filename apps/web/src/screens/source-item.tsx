import { useEffect, useId, useLayoutEffect, useRef } from "react";
import { Card } from "@/components/card";
import { Key } from "@/components/key";
import { Screen } from "@/components/screen";
import { SearchResult } from "@/components/search-result";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

type SourceItemProps = {
  title: string;
  /** Without the source's name, which is the panel's. */
  detail: Omit<Parameters<typeof SearchResult>[0], "source">;
  number: number;
  total: number;
  onPrevious: (() => void) | undefined;
  onNext: (() => void) | undefined;
  onBack: () => void;
};

/** One panel content for all the items reached by stepping (SRC-36, SRC-37). */
export function SourceItemScreen({
  title,
  detail,
  number,
  total,
  onPrevious,
  onNext,
  onBack,
}: SourceItemProps) {
  const m = messages.sourceItems;
  const frame = useRef<HTMLDivElement>(null);
  const previous = useRef<HTMLButtonElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const place = useId();

  // Before the first paint, so the focus doesn't pass over the source's name (SRC-39).
  useLayoutEffect(() => {
    const panel = frame.current?.closest("[role=dialog]");
    if (panel) panel.scrollTop = 0;
    frame.current?.querySelector<HTMLElement>("#search-result")?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const root = frame.current;
    const key = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const heading = root?.querySelector("#search-result");
      if (
        event.target !== heading &&
        event.target !== previous.current &&
        event.target !== next.current
      ) {
        return;
      }
      const step =
        event.key === "ArrowLeft" ? onPrevious : event.key === "ArrowRight" ? onNext : undefined;
      if (step) {
        event.preventDefault();
        step();
      }
    };
    root?.addEventListener("keydown", key);
    return () => root?.removeEventListener("keydown", key);
  }, [onPrevious, onNext]);

  return (
    <Screen title={title} onBack={onBack}>
      <div ref={frame} className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            ref={previous}
            disabled={!onPrevious}
            onClick={onPrevious}
            aria-keyshortcuts="ArrowLeft"
          >
            <Key>{m.previousKey}</Key>
            {m.previous}
          </Button>
          {/* In a narrow window on a line of its own, so the buttons stay side by side (HOME-19). */}
          <div
            id={place}
            className="order-first basis-full text-center lg:order-none lg:basis-auto"
          >
            <Text size="sm" tone="muted">
              {m.position(number, total)}
            </Text>
          </div>
          <Button ref={next} disabled={!onNext} onClick={onNext} aria-keyshortcuts="ArrowRight">
            {m.next}
            <Key>{m.nextKey}</Key>
          </Button>
        </div>
        <Card>
          <SearchResult {...detail} headingLevel={2} describedBy={place} />
        </Card>
      </div>
    </Screen>
  );
}
