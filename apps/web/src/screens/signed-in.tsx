import { Card } from "@/components/card";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";
import { messages } from "@/messages/en";

type SignedInProps = {
  email: string;
  onSignOut: () => void;
};

/** The signed-in page: the account's email address and a sign-out button (ACC-6). */
export function SignedIn({ email, onSignOut }: SignedInProps) {
  return (
    <Card centered className="mx-auto w-full max-w-sm">
      <Wordmark />
      <div className="grid gap-1">
        <Text tone="muted">{messages.signedIn.signedInAs}</Text>
        <Text weight="semibold">{email}</Text>
      </div>
      <Button onClick={onSignOut}>{messages.signedIn.signOut}</Button>
    </Card>
  );
}
