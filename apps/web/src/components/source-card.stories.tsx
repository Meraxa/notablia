import { AddCard, SourceCard, type SourceCardProps } from "./source-card";

export default { title: "Components / Source card" };

const noop = () => {};

const base: SourceCardProps = {
  sort: "notes",
  title: "Technical notes",
  states: { known: 41, learning: 18, notStarted: 27 },
  itemCount: 98,
  lessons: null,
  today: 7,
  update: false,
  paused: false,
  onOpen: noop,
};

const cards: SourceCardProps[] = [
  {
    ...base,
    sort: "course",
    title: "Hokusai's life and work",
    states: { known: 6, learning: 9, notStarted: 33 },
    lessons: { finished: 2, total: 12 },
    today: 2,
  },
  {
    ...base,
    sort: "vocabulary",
    title: "English vocabulary",
    states: { known: 412, learning: 96, notStarted: 732 },
    today: 13,
  },
  { ...base, update: true },
  { ...base, sort: "quotes", title: "Book notes", states: null, itemCount: 212, today: 3 },
  {
    ...base,
    sort: "vocabulary",
    title: "Japanese kana with a rather long title that needs a second line",
    states: { known: 46, learning: 12, notStarted: 62 },
    paused: true,
  },
];

/** Every sort and label (HOME-13, HOME-14), and the card that adds something (HOME-15). */
export const Library = () => (
  <ul className="grid gap-4 lg:grid-cols-3">
    {cards.map((card) => (
      <li key={card.title}>
        <SourceCard {...card} />
      </li>
    ))}
    <li>
      <AddCard onAdd={noop} />
    </li>
  </ul>
);
