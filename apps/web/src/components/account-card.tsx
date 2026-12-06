import type { ReactNode } from "react";
import { Card } from "@/components/card";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";
import { messages } from "@/messages/en";

/**
 * The frame of the screens before the app has an account's data: checking,
 * sign-in and offline. The header (wordmark and tagline) and the footer (the
 * invite note) are the same on each, and the body between them has a fixed
 * height with its content at the top. Moving between the screens, or a note
 * appearing, changes only the body's content: nothing else on the card moves.
 *
 * `onInstall` shows the Install button at the end of the body (APP-2). The
 * browser offers installation a moment after loading, so the button appears
 * below the content and the body's height already has room for it.
 */
export function AccountCard({
  children,
  onInstall,
}: {
  children: ReactNode;
  /** Opens the browser's install dialog; null while the browser offers no installation. */
  onInstall?: (() => void) | null;
}) {
  return (
    <Card centered className="mx-auto w-full max-w-sm">
      <header className="grid gap-2">
        <Wordmark />
        <Text>{messages.account.tagline}</Text>
      </header>
      <div className="grid min-h-52 w-full content-start justify-items-center gap-4">
        {children}
        {onInstall && <Button onClick={onInstall}>{messages.account.install}</Button>}
      </div>
      <Text tone="muted" size="sm">
        {messages.account.inviteOnly}
      </Text>
    </Card>
  );
}
