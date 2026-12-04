import { AccountCard } from "@/components/account-card";
import { GoogleSignInButton } from "@/components/google-sign-in-button";
import { Notice } from "@/components/notice";
import type { SignInFailure } from "@/lib/auth";
import { messages } from "@/messages/en";

type SignInProps = {
  /** Why the last sign-in didn't finish, shown as a note (ACC-4, ACC-5). */
  failure: SignInFailure | null;
  busy: boolean;
  onContinue: () => void;
};

/** The signed-out screen: one button that signs in with Google (ACC-1). */
export function SignIn({ failure, busy, onContinue }: SignInProps) {
  return (
    <AccountCard>
      <GoogleSignInButton onClick={onContinue} busy={busy} />
      {failure && <Notice>{messages.signIn[failure]}</Notice>}
    </AccountCard>
  );
}
