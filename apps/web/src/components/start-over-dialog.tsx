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

type StartOverDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Names the item, how many items, or the source. */
  title: string;
  /** What is lost, in numbers (SCH-33, SRC-48). */
  text: string;
  onStartOver: () => void;
};

/**
 * Asks before an item, several or a whole source start over: a reset can't be
 * taken back (SCH-33). **Cancel** has the focus.
 */
export function StartOverDialog({
  open,
  onOpenChange,
  title,
  text,
  onStartOver,
}: StartOverDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>{text}</AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel>{messages.dialog.cancel}</AlertDialogCancel>
          <AlertDialogAction onClick={onStartOver}>{messages.startOver.action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
