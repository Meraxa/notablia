import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

type GoogleSignInButtonProps = {
  onClick: () => void;
  /** True while the app asks the backend for Google's address. */
  busy?: boolean;
};

/** The only way to sign in (ACC-1): the main action of the sign-in screen. */
export function GoogleSignInButton({ onClick, busy = false }: GoogleSignInButtonProps) {
  return (
    <Button variant="primary" className="w-full" onClick={onClick} disabled={busy}>
      {busy ? messages.signIn.opening : messages.signIn.continueWithGoogle}
    </Button>
  );
}
