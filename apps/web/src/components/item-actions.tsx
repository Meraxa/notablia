import { useEffect, useRef, useState } from "react";
import { Notice } from "@/components/notice";
import { SEARCH_RESULT_STATUS, type StatusLine } from "@/components/search-result";
import { StartOverDialog } from "@/components/start-over-dialog";
import { Button } from "@/components/ui/button";
import type { Loss } from "@/lib/item-actions";
import { messages } from "@/messages/en";

type ItemActionsProps = {
  /** What the item's status says; once an action changed it, it takes the focus. */
  status: readonly StatusLine[];
  marked: boolean;
  /** Marks the item, or takes it back; rejects when that can't be stored. */
  onMark: (kind: "mark" | "unmark") => Promise<void>;
  /** **Start over**, in the source's panel, for an item with a card or a mark; null otherwise. */
  startOver?: { loss: Loss; onStartOver: () => Promise<void> } | null;
};

/**
 * What can be done with an opened item to memorize, below its status in a
 * `SearchResult` (SCH-31, SRC-40): **Never ask again** or **Learn again**, each
 * of which takes back the other, and **Start over**, which asks first.
 */
export function ItemActions({ status, marked, onMark, startOver = null }: ItemActionsProps) {
  const acted = useRef(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  // An item that waits for its lesson keeps its status, but the button goes.
  const state = JSON.stringify([marked, startOver !== null, status.map(({ text }) => text)]);
  const seen = useRef(state);
  useEffect(() => {
    if (seen.current === state) return;
    seen.current = state;
    if (!acted.current) return;
    acted.current = false;
    document.getElementById(SEARCH_RESULT_STATUS)?.focus();
  }, [state]);

  async function act(change: () => Promise<void>) {
    if (busy) return;
    acted.current = true;
    setFailed(false);
    setBusy(true);
    try {
      await change();
    } catch {
      acted.current = false;
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button
          className="grow"
          aria-disabled={busy || undefined}
          // Its opposite takes its place: a double click would take it back.
          onClick={(event) => {
            if (event.detail <= 1) void act(() => onMark(marked ? "unmark" : "mark"));
          }}
        >
          {marked ? messages.search.learnAgain : messages.session.neverAskAgain}
        </Button>
        {startOver && (
          <Button
            className="grow"
            aria-disabled={busy || undefined}
            onClick={() => !busy && setAsking(true)}
          >
            {messages.startOver.action}
          </Button>
        )}
      </div>
      {failed && <Notice>{messages.session.markUnsaved}</Notice>}
      {startOver && (
        <StartOverDialog
          open={asking}
          onOpenChange={setAsking}
          title={messages.startOver.title(startOver.loss)}
          text={messages.startOver.text(startOver.loss)}
          onStartOver={() => void act(startOver.onStartOver)}
        />
      )}
    </>
  );
}
