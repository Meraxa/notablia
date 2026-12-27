import { useState } from "react";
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

/**
 * Signing out (ACC-11): it saves the unsaved reviews first, and asks only
 * when that fails. The warning is for the caller to render, so it also
 * appears over a session started meanwhile.
 */
export function useSignOut({
  unsavedReviews,
  onSaveProgress,
  onSignOut,
}: {
  /** Reviews and feedback on this device that haven't reached the account yet. */
  unsavedReviews: number;
  /** Saves them; resolves to whether all are saved. */
  onSaveProgress: () => Promise<boolean>;
  onSignOut: () => void;
}) {
  const [step, setStep] = useState<"saving" | "warning" | null>(null);
  async function signOut() {
    if (step === "saving") return;
    if (unsavedReviews === 0) return onSignOut();
    setStep("saving");
    const saved = await onSaveProgress();
    setStep(saved ? null : "warning");
    if (saved) onSignOut();
  }
  return {
    saving: step === "saving",
    signOut: () => void signOut(),
    warning: (
      <SignOutWarning
        open={step === "warning"}
        onOpenChange={(open) => !open && setStep(null)}
        unsavedReviews={unsavedReviews}
        onConfirm={onSignOut}
      />
    ),
  };
}
