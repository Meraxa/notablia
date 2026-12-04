import { AccountCard } from "@/components/account-card";
import { Text } from "@/components/text";
import { messages } from "@/messages/en";

/**
 * Shown while the app checks the session at start, for example right after
 * Google sent the browser back. Only the account card's body differs from the
 * sign-in screen and the signed-in page.
 */
export function Checking() {
  return (
    <AccountCard>
      <Text tone="muted">{messages.app.checkingSession}</Text>
    </AccountCard>
  );
}
