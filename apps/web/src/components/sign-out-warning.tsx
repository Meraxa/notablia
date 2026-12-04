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

type SignOutWarningProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Reviews on this device that haven't reached the account yet. */
  unsavedReviews: number;
  onConfirm: () => void;
};

/** Asks before a sign-out that would lose unsaved reviews (ACC-11). */
export function SignOutWarning({
  open,
  onOpenChange,
  unsavedReviews,
  onConfirm,
}: SignOutWarningProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogTitle>{messages.signOutWarning.title}</AlertDialogTitle>
        <AlertDialogDescription>
          {messages.signOutWarning.body(unsavedReviews)}
        </AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel>{messages.dialog.cancel}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>
            {messages.signOutWarning.confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
