import { useState } from "react";
import { Card } from "./card";
import { type Destination, Navigation } from "./navigation";
import { Screen } from "./screen";
import { Text } from "./text";

export default { title: "Components / Navigation" };

function Story({ start }: { start: Destination }) {
  const [current, setCurrent] = useState(start);
  return (
    <Navigation current={current} onSelect={setCurrent}>
      <Screen title="A destination">
        <Card>
          <Text>The tab bar sits at the bottom on phones; from md, a rail on the left.</Text>
        </Card>
      </Screen>
    </Navigation>
  );
}

/** Today is current. */
export const OnToday = () => <Story start="today" />;

/** Search is current. */
export const OnSearch = () => <Story start="search" />;

/** Account is current. */
export const OnAccount = () => <Story start="account" />;
