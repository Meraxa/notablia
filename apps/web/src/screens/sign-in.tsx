import { Card } from "@/components/card";
import { GoogleSignInButton } from "@/components/google-sign-in-button";
import { Notice } from "@/components/notice";
import { Text } from "@/components/text";
import { Wordmark } from "@/components/wordmark";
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
    <Card centered className="mx-auto w-full max-w-sm">
      <Wordmark />
      <Text>{messages.signIn.tagline}</Text>
      <GoogleSignInButton onClick={onContinue} busy={busy} />
      <Text tone="muted" size="sm">
        {messages.signIn.inviteOnly}
      </Text>
      {failure && <Notice>{messages.signIn[failure]}</Notice>}
    </Card>
  );
}
