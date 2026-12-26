import { type DayCount, MIN_RECALLS } from "@notablia/scheduler";
import { BarChart } from "@/components/bar-chart";
import { Card } from "@/components/card";
import { Heading } from "@/components/heading";
import { Screen } from "@/components/screen";
import { ShareBar } from "@/components/share-bar";
import { Stat } from "@/components/stat";
import { Text } from "@/components/text";
import type { SourceStates, StatisticsData } from "@/lib/statistics";
import { messages } from "@/messages/en";

const m = messages.statistics;

const total = (days: readonly DayCount[]) => days.reduce((sum, { count }) => sum + count, 0);

const barsOf = (days: readonly DayCount[]) =>
  days.map(({ day, count }) => ({ name: m.dayCount(day, count), value: count }));

/**
 * The Statistics screen (STAT-1, STAT-2): what the user remembered, the cards
 * of the last 30 days, the reviews coming up, how far they are in each source
 * and their quotes; or, with null, that nothing is there before the first
 * session.
 */
export function Statistics({ statistics }: { statistics: StatisticsData | null }) {
  return (
    <Screen title={messages.nav.statistics}>
      {statistics ? (
        <>
          <Remembered {...statistics.recalls} />
          <History days={statistics.history} />
          <Forecast days={statistics.forecast} />
          {statistics.sources.length > 0 && <BySource sources={statistics.sources} />}
          {statistics.quotes && <Quotes {...statistics.quotes} />}
        </>
      ) : (
        <Card>
          <Text>{m.empty}</Text>
        </Card>
      )}
    </Screen>
  );
}

/** The share remembered, once enough cards have come back (STAT-6). */
function Remembered({ total, remembered }: StatisticsData["recalls"]) {
  const enough = total >= MIN_RECALLS;
  return (
    <Card>
      <Heading>{m.remembered}</Heading>
      {enough && (
        <Text size="3xl" weight="semibold">
          {m.share(remembered / total)}
        </Text>
      )}
      <Text tone="muted" size="sm">
        {enough ? m.rememberedOf(remembered, total) : m.notEnough(MIN_RECALLS, total)}
      </Text>
    </Card>
  );
}

/** The cards of each of the last 30 days (STAT-7). */
function History({ days }: { days: readonly DayCount[] }) {
  const cards = total(days);
  const learned = days.filter(({ count }) => count > 0).length;
  return (
    <Card>
      <Heading>{m.history}</Heading>
      <Text>{cards > 0 ? m.historyTotal(cards, learned) : m.historyEmpty}</Text>
      {cards > 0 && <BarChart bars={barsOf(days)} first={m.day(days[0].day)} last={m.today} />}
    </Card>
  );
}

/** The cards coming due on each of the next 14 days (STAT-8, STAT-9). */
function Forecast({ days }: { days: readonly DayCount[] }) {
  return (
    <Card>
      <Heading>{m.forecast}</Heading>
      {total(days) > 0 ? (
        <>
          <Text>{m.forecastTotal(days[0].count, total(days.slice(0, 7)))}</Text>
          <BarChart
            bars={barsOf(days)}
            first={m.tomorrow}
            last={m.day(days[days.length - 1].day)}
          />
          <Text tone="muted" size="sm">
            {m.forecastHint}
          </Text>
        </>
      ) : (
        <Text>{m.forecastEmpty}</Text>
      )}
    </Card>
  );
}

/** Each source's items: known, learning and not started (STAT-11). */
function BySource({ sources }: { sources: readonly SourceStates[] }) {
  return (
    <Card>
      <Heading>{m.bySource}</Heading>
      <div className="grid gap-6">
        {sources.map(({ feedId, title, known, learning, notStarted }) => (
          <div key={feedId} className="grid gap-1">
            <Heading level={3}>{title}</Heading>
            <ShareBar
              parts={[
                { value: known, text: m.known(known) },
                { value: learning, text: m.learning(learning) },
                { value: notStarted, text: m.notStarted(notStarted) },
              ]}
            />
          </div>
        ))}
      </div>
    </Card>
  );
}

/** The quotes that came back in the last 30 days (STAT-12). */
function Quotes({ cameBack, more, less }: NonNullable<StatisticsData["quotes"]>) {
  return (
    <Card>
      <Heading>{m.quotes}</Heading>
      <div className="flex flex-wrap gap-x-6 gap-y-4">
        <Stat value={cameBack} label={m.cameBack} />
        <Stat value={more} label={m.more} />
        <Stat value={less} label={m.less} />
      </div>
      <Text tone="muted" size="sm">
        {m.lastDays}
      </Text>
    </Card>
  );
}
