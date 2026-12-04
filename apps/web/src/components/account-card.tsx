import type { ReactNode } from "react";
import { Card } from "@/components/card";
import { Text } from "@/components/text";
import { Wordmark } from "@/components/wordmark";
import { messages } from "@/messages/en";

/**
 * The frame of the account screens: checking, sign-in and signed-in. The
 * header (wordmark and tagline) and the footer (the invite note) are the same
 * on each, and the body between them has a fixed height with its content at
 * the top. Moving between the screens, or a note appearing, changes only the
 * body's content: nothing else on the card moves.
 */
export function AccountCard({ children }: { children: ReactNode }) {
  return (
    <Card centered className="mx-auto w-full max-w-sm">
      <header className="grid gap-2">
        <Wordmark />
        <Text>{messages.account.tagline}</Text>
      </header>
      <div className="grid min-h-36 w-full content-start justify-items-center gap-4">
        {children}
      </div>
      <Text tone="muted" size="sm">
        {messages.account.inviteOnly}
      </Text>
    </Card>
  );
}
