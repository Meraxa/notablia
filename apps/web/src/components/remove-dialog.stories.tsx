import { RemoveDialog } from "./remove-dialog";

export default { title: "Components / Remove dialog" };

const noop = () => {};

/** Confirming a removal, which keeps progress (SRC-23). */
export const Open = () => (
  <RemoveDialog open onOpenChange={noop} title="How notablia works" onRemove={noop} />
);

/** A source from a file, removed for good, with Export first (HOST-12). */
export const FromAFile = () => (
  <RemoveDialog
    open
    onOpenChange={noop}
    title="Hokusai"
    onRemove={noop}
    exportFirst={{ onExport: noop, exporting: false, error: null, offline: false }}
  />
);

/** The file is being made: Export and Remove keep the focus but do nothing. */
export const Exporting = () => (
  <RemoveDialog
    open
    onOpenChange={noop}
    title="Hokusai"
    onRemove={noop}
    exportFirst={{ onExport: noop, exporting: true, error: null, offline: false }}
  />
);

/** Exporting failed: the dialog stays open and says why. */
export const ExportFailed = () => (
  <RemoveDialog
    open
    onOpenChange={noop}
    title="Hokusai"
    onRemove={noop}
    exportFirst={{
      onExport: noop,
      exporting: false,
      error: "notablia can't be reached right now. Please try again.",
      offline: false,
    }}
  />
);
