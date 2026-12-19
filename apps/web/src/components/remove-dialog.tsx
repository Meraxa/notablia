import { Notice } from "@/components/notice";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

/** A source from a file is removed for good, and can be exported first (HOST-12). */
type ExportFirst = {
  onExport: () => void;
  /** The file is being made: **Export** and **Remove** keep the focus but do nothing. */
  exporting: boolean;
  /** Why the last export failed. */
  error: string | null;
  /** Export needs a connection (HOST-11). */
  offline: boolean;
};

type RemoveDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The source's title. */
  title: string;
  onRemove: () => void;
  /** Only for a source from a file. */
  exportFirst?: ExportFirst;
};

/**
 * Asks before a source is removed. A source with an address keeps its
 * progress (SRC-23); a source from a file is removed for good, and its
 * **Export** saves a copy and keeps the dialog open (HOST-12).
 */
export function RemoveDialog({
  open,
  onOpenChange,
  title,
  onRemove,
  exportFirst,
}: RemoveDialogProps) {
  const m = exportFirst ? messages.source.removeFileDialog : messages.source.removeDialog;
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogTitle>{m.title(title)}</AlertDialogTitle>
        <AlertDialogDescription>{m.body}</AlertDialogDescription>
        {exportFirst?.error && <Notice>{exportFirst.error}</Notice>}
        <AlertDialogFooter>
          <AlertDialogCancel>{messages.dialog.cancel}</AlertDialogCancel>
          {exportFirst && (
            <Button
              disabled={exportFirst.offline}
              aria-disabled={exportFirst.exporting || undefined}
              onClick={() => {
                if (!exportFirst.exporting) exportFirst.onExport();
              }}
            >
              {messages.source.export}
            </Button>
          )}
          <AlertDialogAction
            aria-disabled={exportFirst?.exporting || undefined}
            onClick={(event) => {
              // Not before the file is saved: preventing the click keeps the dialog open.
              if (exportFirst?.exporting) event.preventDefault();
              else onRemove();
            }}
          >
            {messages.source.removeDialog.confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
