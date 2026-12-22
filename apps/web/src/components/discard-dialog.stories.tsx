import { DiscardDialog } from "./discard-dialog";

export default { title: "Components / Discard dialog" };

const noop = () => {};

/** Confirming that a new source from an agent is discarded (HOST-21). */
export const Open = () => (
  <DiscardDialog open onOpenChange={noop} title="Hokusai" onDiscard={noop} />
);
