import type { LessonState } from "@notablia/scheduler";
import { PRINT_PICTURE } from "@/components/picture.sample";
import { months } from "@/components/statistics.sample";
import type { DeviceCourse } from "@/lib/courses";
import { SOURCE_DEFAULTS } from "@/lib/db";
import type { StartData, StartSource } from "@/lib/start";
import { Home, type HomeProps } from "./home";
import { git, hokusai } from "./waiting-sources.sample";

export default { title: "Screens / Home" };

const noop = () => {};
const now = new Date("2026-12-27T10:00:00Z");

const source = (
  more: Partial<StartSource> & Pick<StartSource, "feedId" | "title">,
): StartSource => ({
  versionId: "v1",
  itemCount: 86,
  url: `https://example.com/${more.feedId}/learn.json`,
  origin: null,
  addedAt: now,
  uploadedAt: null,
  author: null,
  homepage: null,
  description: null,
  license: null,
  credits: null,
  policyCounts: { memorize: 86 },
  paused: false,
  lessons: null,
  sort: "notes",
  states: { known: 41, learning: 18, notStarted: 27 },
  today: 0,
  autoUpdate: SOURCE_DEFAULTS.autoUpdate,
  pausedUntil: SOURCE_DEFAULTS.pausedUntil,
  lastUpdate: SOURCE_DEFAULTS.lastUpdate,
  failure: SOURCE_DEFAULTS.failure,
  update: SOURCE_DEFAULTS.update,
  ...more,
});

function course(
  feedId: string,
  title: string,
  titles: [string, string][],
  finished: number,
): DeviceCourse {
  const lessons = titles.map(([name, unit], index) => {
    const state: LessonState =
      index < finished ? "finished" : index === finished ? "next" : "locked";
    return { feedId, itemId: name, number: index + 1, title: name, unit, state, picture: null };
  });
  const next = lessons[finished] ?? null;
  return { feedId, title, addedAt: now, paused: false, lessons, finished, next };
}

const works = course(
  "f1",
  "Hokusai's life and work",
  [
    ["A boy from Edo", "Life"],
    ["Learning to carve", "Life"],
    ["The Great Wave", "Works"],
    ["Thirty-six views", "Works"],
    ["How a print is made", "Technique"],
    ["Blue from Berlin", "Technique"],
    ["Sketches for everyone", "Works"],
    ["Thirty names", "Life"],
  ],
  2,
);
const basics = course(
  "f5",
  "Learning science basics",
  [
    ["Forgetting", "Memory"],
    ["Testing yourself", "Memory"],
    ["Spacing", "Practice"],
  ],
  3,
);

const data: StartData = {
  sources: [
    source({
      feedId: "f1",
      title: works.title,
      sort: "course",
      lessons: { finished: 2, total: 8 },
      states: { known: 6, learning: 9, notStarted: 33 },
      today: 2,
    }),
    source({
      feedId: "f2",
      title: "English vocabulary",
      sort: "vocabulary",
      states: { known: 412, learning: 96, notStarted: 732 },
      today: 13,
    }),
    source({
      feedId: "f3",
      title: "Technical notes",
      today: 7,
      update: { versionId: "v2", added: 2, changed: 1, removed: 0, big: 0 },
    }),
    source({
      feedId: "f4",
      title: "Book notes",
      sort: "quotes",
      states: null,
      itemCount: 212,
      today: 3,
    }),
    source({
      feedId: "f5",
      title: basics.title,
      sort: "course",
      lessons: { finished: 3, total: 3 },
      states: { known: 19, learning: 3, notStarted: 0 },
    }),
  ],
  due: 12,
  newToday: 10,
  quotes: 3,
  next: null,
  allPaused: false,
  updates: ["Technical notes"],
  waiting: [hokusai],
  courses: [works, basics],
  course: works,
  newUsedUp: false,
  answeredToday: false,
  forecast: months.forecast,
};

function story(changes: Partial<StartData> = {}, props: Partial<HomeProps> = {}) {
  return () => (
    <Home
      data={{ ...data, ...changes }}
      statistics={months}
      now={now}
      picture={PRINT_PICTURE}
      onLearn={noop}
      onLearnSource={noop}
      onOpenLesson={noop}
      onOpenSource={noop}
      onAdd={noop}
      onReview={noop}
      onLater={noop}
      onOpenWaiting={noop}
      onLaterNew={noop}
      catalog={[
        {
          url: "https://docs.notablia.dev/feeds/how-notablia-works/learn.json",
          title: "How notablia works",
          description:
            "A short course in four lessons: spaced repetition, ratings, sessions and sources.",
          itemCount: 23,
        },
        {
          url: "https://docs.notablia.dev/feeds/learning-science-basics/learn.json",
          title: "Learning science basics",
          description: "How memory works and which ways of studying make learning last.",
          itemCount: 26,
        },
      ]}
      onOpenFeed={noop}
      onConnectAgent={noop}
      {...props}
    />
  );
}

/** A day with everything on it (HOME-1, HOME-7 to HOME-16). */
export const Default = story();

/** Nothing left, after learning (HOME-9): the lesson is the main action (CRS-16). */
export const Done = story({
  due: 0,
  newToday: 0,
  quotes: 0,
  next: { when: "tomorrow" },
  answeredToday: true,
  newUsedUp: true,
  updates: [],
  waiting: [],
  sources: data.sources.map((one) => ({ ...one, today: 0, update: null })),
});

/** Every source is paused, and nothing was answered (HOME-9, SRC-26). */
export const AllPaused = story({
  due: 0,
  newToday: 0,
  quotes: 0,
  allPaused: true,
  updates: [],
  waiting: [],
  course: null,
  courses: data.courses.map((one) => ({ ...one, paused: true })),
  sources: data.sources.map((one) => ({ ...one, today: 0, update: null, paused: true })),
});

/** One source without lessons, before the first rating: no Lessons, no Progress, no choice of a sort (HOME-1, HOME-14). */
export const OneSource = story(
  {
    due: 0,
    newToday: 10,
    quotes: null,
    updates: [],
    waiting: [],
    courses: [],
    course: null,
    sources: [
      source({
        feedId: "f3",
        title: "Technical notes",
        today: 10,
        states: { known: 0, learning: 0, notStarted: 86 },
      }),
    ],
  },
  { statistics: null, picture: null },
);

const TITLES = [
  "Hokusai's life and work",
  "Learning science basics",
  "The French Revolution in twelve short lessons",
  "Bread",
  "How the internet finds an address",
  "Reading an electricity bill",
  "Chess openings",
];

/** Many courses and sources, some with long titles. */
export const Many = story({
  courses: TITLES.map((title, index) => ({ ...works, feedId: `c${index}`, title })),
  course: { ...works, feedId: "c0" },
  sources: Array.from({ length: 34 }, (_, index) =>
    source({
      feedId: `s${index}`,
      title:
        index === 4
          ? "Everything I noted about the incident of last November"
          : `Notes ${index + 1}`,
      today: index % 3,
      paused: index === 7,
    }),
  ),
});

/** Several new sources wait, saving fails, and something was removed (HOST-18, HOST-19, SYNC-14, HOME-6). */
export const Notices = story(
  { waiting: [hokusai, git] },
  {
    problem: { what: "saving", since: new Date("2026-12-25T10:00:00Z"), count: 12 },
    notice: "Security notes was removed.",
  },
);

/** The page before the first source (HOME-17). */
export const FirstDay = story({ sources: [], courses: [], course: null, updates: [], waiting: [] });

/** The first day, with a source from an agent waiting. */
export const FirstDayWithNewSource = story({ sources: [], courses: [], course: null, updates: [] });
