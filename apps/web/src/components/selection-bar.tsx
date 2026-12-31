import { Ellipsis } from "lucide-react";
import type { MouseEvent } from "react";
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
 * The parts of the top line of **Select items** (`Screen`'s `bar`): how many
 * items are selected with what can be done with them, or what just happened
 * with **Undo**. Screen readers hear its text whenever it changes. In a narrow
 * window the buttons stand on a second line (HOME-19), which has its room from
 * the start: selecting the first item moves no row.
 */
export function SelectionBar({ state, failed, onChange }: SelectionBarProps) {
  const m = messages.selectItems;
  const main = state.kind === "selected" ? mainChange(state) : null;
  const some = state.kind === "selected" && state.marked > 0 && main === "mark";
  const undo = state.kind === "done" ? state.onUndo : null;
  const mac = isMac();
  // The main action and Undo take each other's place: the second click of a
  // double one would take back what the first one did.
  const once = (action: () => void) => (event: MouseEvent) => {
    if (event.detail <= 1) action();
  };
  return (
    <>
      <p
        role="status"
        className={
          state.kind === "none" ? "sr-only" : "flex-1 text-base text-foreground wrap-anywhere"
        }
      >
        {state.kind === "selected" && m.selected(state.count)}
        {state.kind === "saving" && m.saving(state.count)}
        {state.kind === "done" && <DoneText {...state} />}
      </p>
      <div className="order-last flex min-h-13 basis-full items-center justify-end gap-2 lg:order-none lg:min-h-0 lg:basis-auto">
        {/* Before the main action, which then stays in its place. */}
        {main && state.kind === "selected" && (some || state.startable > 0) && (
          <Menu
            label={m.more}
            trigger={
              <Button variant="icon" aria-label={m.more}>
                <Ellipsis aria-hidden="true" className="size-6" />
              </Button>
            }
          >
            {some && (
              <MenuItem onSelect={() => onChange("unmark")}>{messages.search.learnAgain}</MenuItem>
            )}
            {state.startable > 0 && (
              <MenuItem onSelect={() => onChange("reset")}>{messages.startOver.action}</MenuItem>
            )}
          </Menu>
        )}
        {main && (
          <Button
            variant="primary"
            aria-keyshortcuts={mac ? "Meta+Enter" : "Control+Enter"}
            onClick={once(() => onChange(main))}
          >
            {main === "mark" ? messages.session.neverAskAgain : messages.search.learnAgain}
            <Key>{mac ? messages.keys.cmdEnter : messages.keys.ctrlEnter}</Key>
          </Button>
        )}
        {undo && <Button onClick={once(undo)}>{messages.session.undo}</Button>}
      </div>
      {failed && (
        <div className="order-last basis-full">
          <Notice>{messages.session.markUnsaved}</Notice>
        </div>
      )}
    </>
  );
}
