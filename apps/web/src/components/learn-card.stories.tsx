import { DoneCard, LearnCard } from "./learn-card";

export default { title: "Components / Learn card" };

const noop = () => {};

export const Default = () => (
  <LearnCard
    due={12}
    newToday={10}
    quotes={3}
    bySource={[
      { feedId: "1", title: "English vocabulary", count: 13, onLearn: noop },
      { feedId: "2", title: "Technical notes", count: 7, onLearn: noop },
      { feedId: "3", title: "Book notes", count: 3, onLearn: noop },
      { feedId: "4", title: "Hokusai's life and work", count: 2, onLearn: noop },
    ]}
    onLearn={noop}
  />
);

export const OneCard = () => (
  <LearnCard
    due={1}
    newToday={0}
    quotes={null}
    bySource={[{ feedId: "1", title: "How notablia works", count: 1, onLearn: noop }]}
    onLearn={noop}
  />
);

export const LongTitlesAndMoreSources = () => (
  <LearnCard
    due={22}
    newToday={0}
    quotes={null}
    bySource={Array.from({ length: 22 }, (_, i) => ({
      feedId: `source-${i}`,
      title:
        i === 0
          ? "Field notes on software architecture, operations and long-running systems"
          : `Reference and review notes ${i}`,
      count: 1,
      onLearn: noop,
    }))}
    onLearn={noop}
  />
);

export const Done = () => <DoneCard title="Done for today" lines={["Next review tomorrow."]} />;

export const AllPaused = () => (
  <DoneCard title="Nothing to learn right now" lines={["All your sources are paused."]} />
);
