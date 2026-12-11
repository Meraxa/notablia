import { Card } from "./card";
import { Screen } from "./screen";
import { Text } from "./text";

export default { title: "Components / Screen" };

const noop = () => {};

/** The Today screen's header: the wordmark. */
export const Today = () => (
  <Screen wordmark>
    <Card>
      <Text>The Today screen's content.</Text>
    </Card>
  </Screen>
);

/** A destination's header: its name. */
export const Destination = () => (
  <Screen title="Sources">
    <Card>
      <Text>The screen's content.</Text>
    </Card>
  </Screen>
);

/** A screen opened from a destination: Back and the screen's name. */
export const WithBack = () => (
  <Screen title="Add a source" onBack={noop}>
    <Card>
      <Text>The screen's content.</Text>
    </Card>
  </Screen>
);
