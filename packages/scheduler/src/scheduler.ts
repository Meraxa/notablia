// FSRS with notablia's settings (docs/architecture/scheduling.md, "FSRS
// settings"), and the four ratings (SCH-1).
import { DefaultScheduler, Rating as FsrsRating } from "ts-fsrs";

/** The FSRS grades the four rating buttons stand for (SCH-1). */
export const RATINGS = { again: 1, hard: 2, good: 3, easy: 4 } as const;
export type RatingName = keyof typeof RATINGS;
export type Rating = (typeof RATINGS)[RatingName];

const GRADE = {
  1: FsrsRating.Again,
  2: FsrsRating.Hard,
  3: FsrsRating.Good,
  4: FsrsRating.Easy,
} as const satisfies Record<Rating, unknown>;

/**
 * The settings every card is scheduled with. Changing one changes how the
 * review log replays (SCH-16), so they are named here and nowhere else.
 */
export const SETTINGS = {
  version: "FSRS-7",
  desiredRetention: 0.9,
  enableShortTerm: true,
  learningSteps: ["1m", "10m"],
  relearningSteps: ["10m"],
  maximumInterval: 36_500,
  // Fuzz is seeded with the card's ID and repetitions, so a replay fuzzes alike.
  enableFuzz: true,
  // Keeps the learning steps: otherwise FSRS-7 may skip them for a new card.
  allowModelOverride: false,
} as const;

function create() {
  return DefaultScheduler({
    ...SETTINGS,
    learningSteps: [...SETTINGS.learningSteps],
    relearningSteps: [...SETTINGS.relearningSteps],
  });
}

type Fsrs = Awaited<ReturnType<typeof create>>;
type FsrsCard = ReturnType<Fsrs["newCard"]>;

/** A skill's FSRS state (scheduling.md, "Skills and cards"); `cardId` is the skill ID. */
export type Card = Omit<FsrsCard, "cardId"> & { cardId: string };

/** Cards are created with the skill ID as their card ID, a string. */
function asCard(card: FsrsCard): Card {
  return { ...card, cardId: String(card.cardId) };
}

export interface RatingPreview {
  rating: Rating;
  card: Card;
  /** From now until the card would come back (SCH-2). */
  intervalMs: number;
}

export interface Scheduler {
  /** The card of a skill that has none yet. */
  newCard(skillId: string, now: Date): Card;
  /** What each rating would do to the card, for the rating buttons (SCH-2). */
  preview(card: Card, now: Date): RatingPreview[];
  /** The card after a rating (SCH-1). */
  rate(card: Card, rating: Rating, now: Date): Card;
}

export async function createScheduler(): Promise<Scheduler> {
  const fsrs = await create();
  return {
    newCard: (skillId, now) => asCard(fsrs.newCard({ now, cardId: skillId })),
    preview: (card, now) =>
      [...fsrs.preview({ card, now })].map(({ grade, card: next }) => ({
        rating: grade as Rating,
        card: asCard(next),
        intervalMs: next.dueAt.getTime() - now.getTime(),
      })),
    rate: (card, rating, now) => asCard(fsrs.review({ card, grade: GRADE[rating], now }).card),
  };
}

/** Whether a card is in learning or relearning: it comes back within minutes. */
export function isLearning(card: Card): boolean {
  return card.scheduleStatus === "learning";
}
