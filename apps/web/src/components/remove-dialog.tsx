import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { messages } from "@/messages/en";

type RemoveDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The source's title. */
  title: string;
  onRemove: () => void;
};

/** Asks before a source is removed, and says that its progress is kept (SRC-23). */
export function RemoveDialog({ open, onOpenChange, title, onRemove }: RemoveDialogProps) {
  const m = messages.source.removeDialog;
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogTitle>{m.title(title)}</AlertDialogTitle>
        <AlertDialogDescription>{m.body}</AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel>{messages.dialog.cancel}</AlertDialogCancel>
          <AlertDialogAction onClick={onRemove}>{m.confirm}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
