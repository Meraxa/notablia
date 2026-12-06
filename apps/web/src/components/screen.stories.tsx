import { Card } from "./card";
import { Screen } from "./screen";
import { Text } from "./text";

export default { title: "Components / Screen" };

const noop = () => {};

/** The start screen's header: the wordmark and the Account button. */
export const Start = () => (
  <Screen onAccount={noop}>
    <Card>
      <Text>The start screen's content.</Text>
    </Card>
  </Screen>
);

/** Every other screen: Back and the screen's name. */
export const WithBack = () => (
  <Screen title="Add a source" onBack={noop}>
    <Card>
      <Text>The screen's content.</Text>
    </Card>
  </Screen>
);
