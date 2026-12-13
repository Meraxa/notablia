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

type LeaveLessonDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLeave: () => void;
};

/** Asks before a lesson is left, and says that its answers aren't kept (CRS-10). */
export function LeaveLessonDialog({ open, onOpenChange, onLeave }: LeaveLessonDialogProps) {
  const m = messages.lesson.leaveDialog;
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogTitle>{m.title}</AlertDialogTitle>
        <AlertDialogDescription>{m.body}</AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel>{m.stay}</AlertDialogCancel>
          <AlertDialogAction onClick={onLeave}>{m.leave}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
