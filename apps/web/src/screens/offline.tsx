import { AccountCard } from "@/components/account-card";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import type { Unreachable } from "@/lib/reachability";
import { messages } from "@/messages/en";

type OfflineProps = {
  reason: Unreachable;
  onTryAgain: () => void;
};

/**
 * Shown instead of the sign-in screen or the signed-in page when the app
 * can't reach the backend at start (APP-5). It goes away by itself once the
 * browser is back online (APP-6).
 */
export function Offline({ reason, onTryAgain }: OfflineProps) {
  return (
    <AccountCard>
      <Text>{messages.offline[reason]}</Text>
      <Button onClick={onTryAgain}>{messages.offline.tryAgain}</Button>
    </AccountCard>
  );
}
