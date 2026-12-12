import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";
import type { PauseLength } from "@/lib/sources";
import { messages } from "@/messages/en";

type PauseDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The source's title. */
  title: string;
  onPause: (length: PauseLength) => void;
};

const LENGTHS: readonly PauseLength[] = ["week", "month", "indefinitely"];

/**
 * Asks how long to pause a source (SRC-20): **For a week**, **For a month**,
 * **Until I resume** or **Cancel**, stacked so each reads in full on a phone.
 */
export function PauseDialog({ open, onOpenChange, title, onPause }: PauseDialogProps) {
  const m = messages.source.pauseDialog;
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogTitle>{m.title(title)}</AlertDialogTitle>
        <AlertDialogDescription>{m.body}</AlertDialogDescription>
        <div className="grid gap-2">
          {LENGTHS.map((length) => (
            <AlertDialogAction
              key={length}
              className={buttonVariants({ variant: "secondary" })}
              onClick={() => onPause(length)}
            >
              {m[length]}
            </AlertDialogAction>
          ))}
          <AlertDialogCancel>{messages.dialog.cancel}</AlertDialogCancel>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
