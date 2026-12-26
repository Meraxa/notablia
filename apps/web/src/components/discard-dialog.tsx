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

type DiscardDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The source's title. */
  title: string;
  onDiscard: () => void;
};

/** Asks before a new source from an agent is discarded (HOST-21): **Cancel** and **Discard**. */
export function DiscardDialog({ open, onOpenChange, title, onDiscard }: DiscardDialogProps) {
  const m = messages.preview.discardDialog;
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogTitle>{m.title(title)}</AlertDialogTitle>
        <AlertDialogDescription>{m.body}</AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel>{messages.dialog.cancel}</AlertDialogCancel>
          <AlertDialogAction onClick={onDiscard}>{m.confirm}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
