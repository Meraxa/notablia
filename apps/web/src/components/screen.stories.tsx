import { Card } from "./card";
import { Screen } from "./screen";
import { Text } from "./text";

export default { title: "Components / Screen" };

const noop = () => {};

/** What the panel shows: its name and its cards. In the panel, it also has Close (UI / Panel). */
export const Default = () => (
  <Screen title="Settings">
    <Card>
      <Text>The content.</Text>
    </Card>
  </Screen>
);

/** Opened from another content of the panel: Back before the name (HOME-4). */
export const WithBack = () => (
  <Screen title="Changes in Technical notes" onBack={noop}>
    <Card>
      <Text>The content.</Text>
    </Card>
  </Screen>
);
