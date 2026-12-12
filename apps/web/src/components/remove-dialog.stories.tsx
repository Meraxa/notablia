import { RemoveDialog } from "./remove-dialog";

export default { title: "Components / Remove dialog" };

const noop = () => {};

/** Confirming a removal, which keeps progress (SRC-23). */
export const Open = () => (
  <RemoveDialog open onOpenChange={noop} title="How notablia works" onRemove={noop} />
);
