import {
  availableAt,
  type Card,
  createScheduler,
  type Feedback,
  isLearning,
  RATINGS,
  type Rating,
  rateAndRecord,
  uuidv7,
} from "@notablia/scheduler";
import type { Page } from "@playwright/test";
import type { CommonFeed } from "../feeds";

// Weeks of learning for the guide's image of Statistics, which no test can
// wait for: a user who starts the sample course, then Learning science
// basics, and learns on most days. The cards come back as the app's own
// scheduler says, and the events are saved as a device saves them.

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const START = 36;
/** Days ago without learning. */
const SKIPPED = new Set([33, 26, 20, 19, 12, 5]);
/** The course's lessons, by the day ago they were finished. */
const LESSONS = [36, 34, 31, 28];
/** Learning science basics: from this many days ago, this many new items a day, this many never. */
const SCIENCE = { from: 25, perDay: 1, left: 5 };

type BackendModule = typeof import("../../src/lib/backend");

interface FeedItem {
  id: string;
  policy: string;
  revision: string;
  steps?: { type: string; item?: string }[];
}

/** An event as `save_learning_events` takes it (data-model.md, "learning_events"). */
export interface Upload {
  id: string;
  kind: "review" | "resurface" | "study";
  skill_id: string;
  revision: string;
  rating: Rating | null;
  feedback: Feedback | null;
  shown_at: string;
  answered_at: string;
  utc_offset: number;
}

/** The same numbers in every run (mulberry32). */
function randomNumbers(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** The events of five weeks with the two feeds, the last ones an hour ago. */
export async function weeksOfLearning(
  course: { feedId: string; feed: CommonFeed },
  science: { feedId: string; feed: CommonFeed },
): Promise<Upload[]> {
  const scheduler = await createScheduler();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const random = randomNumbers(8);
  const events: Upload[] = [];
  const cards = new Map<string, { card: Card; revision: string }>();
  const quotes = new Map<string, { revision: string; from: number }>();
  const itemsOf = ({ feed }: { feed: CommonFeed }) => feed.items as FeedItem[];
  const courseItems = new Map(itemsOf(course).map((item) => [item.id, item]));

  const push = (event: Omit<Upload, "id" | "shown_at" | "answered_at" | "utc_offset">, at: Date) =>
    events.push({
      ...event,
      id: uuidv7(at),
      shown_at: new Date(at.getTime() - 8000).toISOString(),
      answered_at: at.toISOString(),
      utc_offset: 0 - at.getTimezoneOffset(),
    });
  const rate = (skillId: string, revision: string, rating: Rating, at: Date) => {
    const { card } = rateAndRecord(scheduler, {
      skillId,
      revision,
      card: cards.get(skillId)?.card,
      rating,
      shownAt: at,
      ratedAt: at,
      utcOffset: 0,
    });
    cards.set(skillId, { card, revision });
    push({ kind: "review", skill_id: skillId, revision, rating, feedback: null }, at);
  };
  const answer = (skillId: string, revision: string, at: Date) => {
    const feedback = random() < 0.25 ? "more" : random() < 0.15 ? "less" : "fine";
    push({ kind: "resurface", skill_id: skillId, revision, rating: null, feedback }, at);
  };
  /** Mostly Good, and one in ten forgotten, as FSRS expects at a retention of 0.9. */
  let recalls = 0;
  const recall = (): Rating => {
    if (++recalls % 10 === 0) return RATINGS.again;
    const chance = random();
    if (chance < 0.1) return RATINGS.hard;
    return chance > 0.94 ? RATINGS.easy : RATINGS.good;
  };

  const fresh = itemsOf(science).filter((item) => item.policy === "memorize");
  fresh.length -= SCIENCE.left;
  const lessons = itemsOf(course).filter((item) => item.policy === "study");
  const now = Date.now();
  for (let daysAgo = START; daysAgo >= 0; daysAgo--) {
    if (SKIPPED.has(daysAgo)) continue;
    let clock = now - daysAgo * DAY - 60 * MINUTE;
    const next = () => {
      clock += 15_000;
      return new Date(clock);
    };

    // What is due, then a lesson or new items (SCH-5, CRS-5).
    const due = [...cards].filter(([, { card }]) => availableAt(card, timeZone).getTime() <= clock);
    for (const [skillId, { revision }] of due) rate(skillId, revision, recall(), next());
    const lesson = lessons[LESSONS.indexOf(daysAgo)];
    if (lesson) {
      for (const { item } of lesson.steps ?? []) {
        const practised = item === undefined ? undefined : courseItems.get(item);
        if (!practised) continue;
        const skill = practised.policy === "memorize" ? "recall" : "resurface";
        const skillId = `${course.feedId}/${practised.id}/${skill}`;
        if (skill === "recall") rate(skillId, practised.revision, RATINGS.good, next());
        else answer(skillId, practised.revision, next());
      }
      push(
        {
          kind: "study",
          skill_id: `${course.feedId}/${lesson.id}/study`,
          revision: lesson.revision,
          rating: null,
          feedback: null,
        },
        next(),
      );
    }
    if (daysAgo <= SCIENCE.from) {
      for (const item of fresh.splice(0, SCIENCE.perDay)) {
        rate(`${science.feedId}/${item.id}/recall`, item.revision, RATINGS.good, next());
      }
    }

    // Quotes come back after more than a week (RES-2).
    for (const [feedId, items, from] of [
      [course.feedId, itemsOf(course), START],
      [science.feedId, itemsOf(science), SCIENCE.from],
    ] as const) {
      for (const [index, item] of items.filter(({ policy }) => policy === "resurface").entries()) {
        const skillId = `${feedId}/${item.id}/resurface`;
        const seen = quotes.get(skillId)?.from ?? from + 9 - index;
        if (seen - daysAgo < 9) continue;
        quotes.set(skillId, { revision: item.revision, from: daysAgo });
        answer(skillId, item.revision, next());
      }
    }

    // Cards in their learning steps come back within the hour (SCH-11).
    for (let round = 0; round < 6; round++) {
      const learning = [...cards].filter(([, { card }]) => isLearning(card));
      if (learning.length === 0) break;
      for (const [skillId, { card, revision }] of learning) {
        clock = Math.max(clock, card.dueAt.getTime());
        rate(skillId, revision, RATINGS.good, next());
      }
    }
  }
  return events;
}

/** Saves events on the account of the page's signed-in user, as a device does (SYNC-1). */
export function saveEvents(page: Page, events: Upload[]) {
  return page.evaluate(async (all) => {
    const url = "/src/lib/backend.ts"; // a URL on the dev server, loaded in the page
    const { backend } = (await import(url)) as BackendModule;
    const { error } = await backend().rpc("save_learning_events", { p_events: all });
    if (error) throw new Error(error.message);
  }, events);
}
