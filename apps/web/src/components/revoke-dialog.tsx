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

type RevokeDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The token's name. */
  name: string;
  onRevoke: () => void;
  /**
   * Where the focus goes once the dialog closes; by default back to the
   * button that opened it. `preventDefault()` keeps it from going there, such
   * as when **Revoke** removes that button with its token.
   */
  onCloseAutoFocus?: (event: Event) => void;
};

/** Asks before an access token is revoked (MCP-7): **Cancel** and **Revoke**. */
export function RevokeDialog({
  open,
  onOpenChange,
  name,
  onRevoke,
  onCloseAutoFocus,
}: RevokeDialogProps) {
  const m = messages.accessTokens;
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogTitle>{m.revokeDialog.title(name)}</AlertDialogTitle>
        <AlertDialogDescription>{m.revokeDialog.body}</AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel>{messages.dialog.cancel}</AlertDialogCancel>
          <AlertDialogAction onClick={onRevoke}>{m.revoke}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
