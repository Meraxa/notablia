import { useState } from "react";
import { Card } from "./card";
import { type Destination, Navigation } from "./navigation";
import { Screen } from "./screen";
import { Text } from "./text";

export default { title: "Components / Navigation" };

function Story({ start, marked = false }: { start: Destination; marked?: boolean }) {
  const [current, setCurrent] = useState(start);
  return (
    <Navigation current={current} onSelect={setCurrent} sourcesMarked={marked}>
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

/** Statistics is current (STAT-1). */
export const OnStatistics = () => <Story start="statistics" />;

/** Account is current. */
export const OnAccount = () => <Story start="account" />;

/** A source has an update: a dot on Sources (UPD-18). */
export const SourcesMarked = () => <Story start="today" marked />;
