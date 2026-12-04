import { useState } from "react";
import { AccountCard } from "@/components/account-card";
import { SignOutWarning } from "@/components/sign-out-warning";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

type SignedInProps = {
  email: string;
  /** Reviews on this device that haven't reached the account yet (ACC-11). */
  unsavedReviews: number;
  onSignOut: () => void;
  /** Opens the browser's install dialog; null without an offer (APP-2, APP-3). */
  onInstall: (() => void) | null;
};

/**
 * The signed-in page: the account's email address and a sign-out button
 * (ACC-6), which asks first when unsaved reviews would be lost (ACC-11).
 */
export function SignedIn({ email, unsavedReviews, onSignOut, onInstall }: SignedInProps) {
  const [warning, setWarning] = useState(false);
  return (
    <AccountCard onInstall={onInstall}>
      <div className="grid gap-1">
        <Text tone="muted">{messages.signedIn.signedInAs}</Text>
        <Text weight="semibold">{email}</Text>
      </div>
      <Button onClick={() => (unsavedReviews > 0 ? setWarning(true) : onSignOut())}>
        {messages.signedIn.signOut}
      </Button>
      <SignOutWarning
        open={warning}
        onOpenChange={setWarning}
        unsavedReviews={unsavedReviews}
        onConfirm={onSignOut}
      />
    </AccountCard>
  );
}
