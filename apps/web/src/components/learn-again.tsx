import { useEffect, useRef, useState } from "react";
import { Notice } from "@/components/notice";
import { SEARCH_RESULT_STATUS } from "@/components/search-result";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

/**
 * **Learn again** for a marked item (SCH-31), as an action of a `SearchResult`.
 * It stays there without a button for an item that isn't marked: the button
 * goes with the mark, and the new status takes the focus.
 */
export function LearnAgain({
  onLearnAgain,
}: {
  /** Takes the mark back; null for an item that isn't marked. */
  onLearnAgain: (() => Promise<void>) | null;
}) {
  const takenBack = useRef(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (onLearnAgain || !takenBack.current) return;
    takenBack.current = false;
    document.getElementById(SEARCH_RESULT_STATUS)?.focus();
  }, [onLearnAgain]);

  async function takeBack() {
    if (!onLearnAgain || busy) return;
    takenBack.current = true;
    setFailed(false);
    setBusy(true);
    try {
      await onLearnAgain();
    } catch {
      takenBack.current = false;
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {onLearnAgain && (
        <Button aria-disabled={busy || undefined} onClick={() => void takeBack()}>
          {messages.search.learnAgain}
        </Button>
      )}
      {failed && <Notice>{messages.session.markUnsaved}</Notice>}
    </>
  );
}
