import { Ellipsis } from "lucide-react";
import { Key } from "@/components/key";
import { Notice } from "@/components/notice";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem } from "@/components/ui/menu";
import { isMac } from "@/lib/platform";
import type { Change } from "@/lib/selection";
import { messages } from "@/messages/en";

/** What the top line of **Select items** says (SRC-45, SRC-46). */
export type SelectionState =
  /** Nothing selected yet: the title stands there. */
  | { kind: "none" }
  | {
      kind: "selected";
      count: number;
      /** How many of them are marked, and how many have something to start over from. */
      marked: number;
      startable: number;
    }
  | { kind: "saving"; count: number }
  | {
      kind: "done";
      change: Change;
      count: number;
      /** The item's name, when it was only one. */
      name: { text: string; lang?: string | undefined } | null;
      /** Null after starting over, which can't be taken back. */
      onUndo: (() => void) | null;
    };

type SelectionBarProps = {
  state: SelectionState;
  /** The last change couldn't be stored (DEV-15). */
  failed: boolean;
  onChange: (change: Change) => void;
};

/** What **Never ask again** and its key do: the opposite once every selected item is marked. */
export const mainChange = ({ count, marked }: { count: number; marked: number }): Change =>
  marked === count ? "unmark" : "mark";

function DoneText({ change, count, name }: Extract<SelectionState, { kind: "done" }>) {
  const m = messages.selectItems;
  if (!name) return m.done[change](count);
  // The name has a language of its own, apart from the sentence around it.
  const [before, after] = m.doneWith[change]("\n").split("\n");
  return (
    <>
      {before}
      <span lang={name.lang}>{name.text}</span>
      {after}
    </>
  );
}

/**
 * The top line of **Select items**, which stays in view: how many items are
 * selected with what can be done with them, or what just happened with
 * **Undo**. Screen readers hear its text whenever it changes.
 */
export function SelectionBar({ state, failed, onChange }: SelectionBarProps) {
  const m = messages.selectItems;
  const main = state.kind === "selected" ? mainChange(state) : null;
  const some = state.kind === "selected" && state.marked > 0 && main === "mark";
  const mac = isMac();
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <p role="status" className="flex-1 text-base text-foreground wrap-anywhere">
        {state.kind === "selected" && m.selected(state.count)}
        {state.kind === "saving" && m.saving(state.count)}
        {state.kind === "done" && <DoneText {...state} />}
      </p>
      {main && (
        // Side by side, also in a narrow window (HOME-19).
        <div className="flex items-center gap-2">
          <Button
            aria-keyshortcuts={mac ? "Meta+Enter" : "Control+Enter"}
            onClick={() => onChange(main)}
          >
            {main === "mark" ? messages.session.neverAskAgain : messages.search.learnAgain}
            <Key>{mac ? messages.keys.cmdEnter : messages.keys.ctrlEnter}</Key>
          </Button>
          {state.kind === "selected" && (some || state.startable > 0) && (
            <Menu
              label={m.more}
              trigger={
                <Button variant="icon" aria-label={m.more}>
                  <Ellipsis aria-hidden="true" className="size-6" />
                </Button>
              }
            >
              {some && (
                <MenuItem onSelect={() => onChange("unmark")}>
                  {messages.search.learnAgain}
                </MenuItem>
              )}
              {state.startable > 0 && (
                <MenuItem onSelect={() => onChange("reset")}>{messages.startOver.action}</MenuItem>
              )}
            </Menu>
          )}
        </div>
      )}
      {state.kind === "done" && state.onUndo && (
        <Button onClick={state.onUndo}>{messages.session.undo}</Button>
      )}
      {failed && <Notice>{messages.session.markUnsaved}</Notice>}
    </div>
  );
}
