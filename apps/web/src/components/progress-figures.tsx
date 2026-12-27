import { type DayCount, type ItemStates, MIN_RECALLS } from "@notablia/scheduler";
import { BarChart } from "@/components/bar-chart";
import { Card } from "@/components/card";
import { Heading } from "@/components/heading";
import { ShareBar } from "@/components/share-bar";
import { Stat } from "@/components/stat";
import { Text } from "@/components/text";
import type { ProgressData, StatisticsData } from "@/lib/statistics";
import { messages } from "@/messages/en";

const m = messages.statistics;

const total = (days: readonly DayCount[]) => days.reduce((sum, { count }) => sum + count, 0);

const barsOf = (days: readonly DayCount[]) =>
  days.map(({ day, count }) => ({ name: m.dayCount(day, count), value: count }));

/**
 * What **Progress** shows (HOME-16): what the user remembered with how far
 * they are in everything, the cards of the last 30 days with the quotes, and
 * the reviews coming up, next to each other.
 */
export function ProgressFigures({
  statistics,
  states,
}: {
  statistics: ProgressData;
  /** All memorize items of the user's sources by how far they are (STAT-11); null without any. */
  states: ItemStates | null;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Remembered {...statistics.recalls} states={states} />
      <History days={statistics.history} quotes={statistics.quotes} />
      <Forecast days={statistics.forecast} />
    </div>
  );
}

/** The share remembered, once enough cards have come back (STAT-6). */
function Remembered({
  total,
  remembered,
  states,
}: StatisticsData["recalls"] & { states: ItemStates | null }) {
  const enough = total >= MIN_RECALLS;
  return (
    <Card className="content-start">
      <Heading level={3}>{m.remembered}</Heading>
      {enough && (
        <Text size="3xl" weight="semibold">
          {m.share(remembered / total)}
        </Text>
      )}
      <Text tone="muted" size="sm">
        {enough ? m.rememberedOf(remembered, total) : m.notEnough(MIN_RECALLS, total)}
      </Text>
      {states && (
        <div className="grid gap-2 border-t border-line pt-4">
          <Heading level={3}>{m.everything}</Heading>
          <ShareBar
            parts={[
              { value: states.known, text: m.known(states.known) },
              { value: states.learning, text: m.learning(states.learning) },
              { value: states.notStarted, text: m.notStarted(states.notStarted) },
            ]}
          />
        </div>
      )}
    </Card>
  );
}

/** The cards of each of the last 30 days (STAT-7). */
function History({
  days,
  quotes,
}: {
  days: readonly DayCount[];
  quotes: StatisticsData["quotes"];
}) {
  const cards = total(days);
  const learned = days.filter(({ count }) => count > 0).length;
  return (
    <Card className="content-start">
      <Heading level={3}>{m.history}</Heading>
      <Text>{cards > 0 ? m.historyTotal(cards, learned) : m.historyEmpty}</Text>
      {cards > 0 && <BarChart bars={barsOf(days)} first={m.day(days[0].day)} last={m.today} />}
      {quotes && <Quotes {...quotes} />}
    </Card>
  );
}

/** The cards coming due on each of the next 14 days (STAT-8, STAT-9). */
function Forecast({ days }: { days: readonly DayCount[] }) {
  return (
    <Card className="content-start">
      <Heading level={3}>{m.forecast}</Heading>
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

/** The quotes that came back in the last 30 days (STAT-12). */
function Quotes({ cameBack, more, less }: NonNullable<StatisticsData["quotes"]>) {
  return (
    <div className="grid gap-2 border-t border-line pt-4">
      <Heading level={3}>{m.quotes}</Heading>
      <div className="flex flex-wrap gap-x-6 gap-y-4">
        <Stat value={cameBack} label={m.cameBack} />
        <Stat value={more} label={m.more} />
        <Stat value={less} label={m.less} />
      </div>
    </div>
  );
}
