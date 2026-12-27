import { Card } from "@/components/card";
import { Heading } from "@/components/heading";
import { PlainPage } from "@/components/plain-page";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

/**
 * Shown instead of nothing when an error broke a screen or the app can't open
 * its local database (APP-10), with **Reload**.
 */
export function Broken({ onReload }: { onReload: () => void }) {
  const m = messages.broken;
  return (
    <PlainPage>
      <Card>
        <div role="alert" className="grid gap-4">
          <Heading variant="title">{m.title}</Heading>
          <Text tone="muted">{m.body}</Text>
        </div>
        <Button variant="primary" className="w-full" onClick={onReload}>
          {m.reload}
        </Button>
      </Card>
    </PlainPage>
  );
}
