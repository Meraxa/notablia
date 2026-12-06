import { ArrowLeft, CircleUserRound } from "lucide-react";
import type { ReactNode } from "react";
import { Heading } from "@/components/heading";
import { Button } from "@/components/ui/button";
import { Wordmark } from "@/components/wordmark";
import { messages } from "@/messages/en";

type ScreenProps = { children: ReactNode } & (
  | {
      /** The start screen: the wordmark and the Account button. */
      onAccount: () => void;
    }
  | {
      /** Every other screen: Back and the screen's name. */
      title: string;
      onBack: () => void;
    }
);

/**
 * The frame of a signed-in screen: its header and its content in a column
 * at most `max-w-md` wide. Until there are three destinations (M4), the
 * header is the only navigation (docs/architecture/design-system.md).
 */
export function Screen(props: ScreenProps) {
  return (
    <div className="mx-auto grid w-full max-w-md content-start gap-4">
      <header className="flex min-h-14 items-center justify-between gap-2">
        {"onAccount" in props ? (
          <>
            <Wordmark size="sm" />
            <Button variant="icon" aria-label={messages.nav.account} onClick={props.onAccount}>
              <CircleUserRound aria-hidden="true" className="size-6" />
            </Button>
          </>
        ) : (
          <>
            <Button variant="icon" aria-label={messages.nav.back} onClick={props.onBack}>
              <ArrowLeft aria-hidden="true" className="size-6" />
            </Button>
            <div className="flex-1">
              <Heading level={1} variant="screen">
                {props.title}
              </Heading>
            </div>
          </>
        )}
      </header>
      {props.children}
    </div>
  );
}
