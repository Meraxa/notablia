import { PauseDialog } from "./pause-dialog";

export default { title: "Components / Pause dialog" };

const noop = () => {};

/** Asking how long to pause (SRC-20). */
export const Open = () => (
  <PauseDialog open onOpenChange={noop} title="How notablia works" onPause={noop} />
);

/** A long title wraps. */
export const LongTitle = () => (
  <PauseDialog
    open
    onOpenChange={noop}
    title="A rather long feed title that needs two lines on a phone"
    onPause={noop}
  />
);
