import { Card } from "@/components/card";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { Panel } from "./panel";

export default { title: "UI / Panel" };

const noop = () => {};

function Story({ back = false, cards = 2 }: { back?: boolean; cards?: number }) {
  return (
    <Panel open onClose={noop} returnFocus={(opener) => opener}>
      <Screen title="Hokusai's life and work" {...(back && { onBack: noop })}>
        {Array.from({ length: cards }, (_, index) => `Card ${index + 1}`).map((name) => (
          <Card key={name}>
            <Text weight="semibold">{name}</Text>
            <Text>Twelve short lessons on the printmaker: his life and his best-known works.</Text>
            <Button>Pause</Button>
          </Card>
        ))}
      </Screen>
    </Panel>
  );
}

export const Default = () => <Story />;

/** Opened from another content of the panel, and longer than the window. */
export const WithBack = () => <Story back cards={8} />;
