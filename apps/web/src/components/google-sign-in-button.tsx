import "@fontsource/google-sans/latin-500.css";
import googleLogo from "@/assets/google-g.svg";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

type GoogleSignInButtonProps = {
  onClick: () => void;
  /** True while the app asks the backend for Google's address. */
  busy?: boolean;
};

/**
 * The only way to sign in (ACC-1), drawn the way Google's branding guidelines
 * require: Google's "G" logo unchanged, Google Sans, Google's light button in
 * Sunrise and its dark button in Midnight (owner exception to DS-1).
 */
export function GoogleSignInButton({ onClick, busy = false }: GoogleSignInButtonProps) {
  return (
    <Button variant="google" className="w-full" onClick={onClick} disabled={busy}>
      <img src={googleLogo} alt="" aria-hidden="true" width={20} height={20} />
      {busy ? messages.signIn.opening : messages.signIn.continueWithGoogle}
    </Button>
  );
}
