import { Card } from "@/components/card";
import { Heading } from "@/components/heading";
import { PlainPage } from "@/components/plain-page";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

type FirstLoadProps = {
  /** Whether loading failed; otherwise it is running. */
  failed: boolean;
  onTryAgain: () => void;
};

/**
 * The page on a device that hasn't loaded the account's data yet
 * (SYNC-9): it says so until the sources and the progress are on the device,
 * and offers **Try again** when loading failed (SYNC-10). The home page follows once they are there.
 * One status region holds both states, so a screen reader hears the failure.
 */
export function FirstLoad({ failed, onTryAgain }: FirstLoadProps) {
  const m = messages.firstLoad;
  return (
    <PlainPage>
      <Card>
        <div role="status" className="grid gap-4">
          {failed ? (
            <>
              <Heading variant="title">{m.failed}</Heading>
              <Text tone="muted">{m.checkConnection}</Text>
            </>
          ) : (
            <>
              <Heading hidden>{messages.home.sections.today}</Heading>
              <Text>{m.loading}</Text>
              <Text tone="muted">{m.once}</Text>
            </>
          )}
        </div>
        {failed && (
          <Button variant="primary" className="w-full" onClick={onTryAgain}>
            {m.tryAgain}
          </Button>
        )}
      </Card>
    </PlainPage>
  );
}
