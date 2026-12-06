import { useState } from "react";
import { Card } from "@/components/card";
import { Screen } from "@/components/screen";
import { SignOutWarning } from "@/components/sign-out-warning";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

type AccountProps = {
  email: string;
  /** Reviews on this device that haven't reached the account yet (ACC-11). */
  unsavedReviews: number;
  onSignOut: () => void;
  /** Opens the browser's install dialog; null without an offer (APP-2, APP-3). */
  onInstall: (() => void) | null;
  onBack: () => void;
};

/**
 * The Account screen, opened from the start screen's header: the account's
 * email address and a sign-out button (ACC-6), which asks first when unsaved
 * reviews would be lost (ACC-11), and the Install button (APP-2).
 */
export function Account({ email, unsavedReviews, onSignOut, onInstall, onBack }: AccountProps) {
  const [warning, setWarning] = useState(false);
  return (
    <Screen title={messages.nav.account} onBack={onBack}>
      <Card>
        <div className="grid gap-1">
          <Text tone="muted">{messages.signedIn.signedInAs}</Text>
          <Text weight="semibold">{email}</Text>
        </div>
        <Button
          className="w-full"
          onClick={() => (unsavedReviews > 0 ? setWarning(true) : onSignOut())}
        >
          {messages.signedIn.signOut}
        </Button>
        {onInstall && (
          <Button className="w-full" onClick={onInstall}>
            {messages.account.install}
          </Button>
        )}
        <SignOutWarning
          open={warning}
          onOpenChange={setWarning}
          unsavedReviews={unsavedReviews}
          onConfirm={onSignOut}
        />
      </Card>
    </Screen>
  );
}
