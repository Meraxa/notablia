import { Navigation } from "@/components/navigation";
import type { DeviceCourse } from "@/lib/courses";
import { PAUSED_INDEFINITELY } from "@/lib/db";
import type { StartSource } from "@/lib/start";
import { SourceScreen } from "./source";

export default { title: "Screens / Source" };

const noop = () => {};
const now = new Date("2026-12-12T10:00:00Z");

const sample: StartSource = {
  feedId: "f1",
  title: "How notablia works",
  itemCount: 19,
  url: "https://docs.notablia.dev/feeds/how-notablia-works/learn.json",
  author: "notablia",
  homepage: "https://docs.notablia.dev/",
  description: null,
  license: null,
  credits: null,
  policyCounts: { memorize: 13, resurface: 3, reference: 3 },
  autoUpdate: false,
  pausedUntil: null,
  paused: false,
  lastUpdate: null,
  failure: null,
  update: null,
  lessons: null,
};

function story(
  source: Partial<StartSource>,
  extra: {
    offline?: boolean;
    busy?: boolean;
    error?: string;
    notice?: string;
    course?: DeviceCourse;
  } = {},
) {
  return () => (
    <Navigation current="sources" onSelect={noop}>
      <SourceScreen
        source={{ ...sample, ...source }}
        now={now}
        offline={extra.offline ?? false}
        busy={extra.busy ?? false}
        error={extra.error ?? null}
        onBack={noop}
        onShowChanges={noop}
        onUpdate={noop}
        notice={extra.notice ?? null}
        onAutoUpdateChange={noop}
        onPause={noop}
        onResume={noop}
        onRemove={noop}
        course={extra.course ?? null}
        onOpenLesson={noop}
      />
    </Navigation>
  );
}

/** A source as it was added. */
export const Default = story({});

/** Updating automatically, with its last update (UPD-13, UPD-17). */
export const UpdatesAutomatically = story({
  autoUpdate: true,
  lastUpdate: { at: new Date("2026-12-12T08:00:00Z"), added: 3, changed: 2, removed: 1 },
});

/** Paused for a week (SRC-20). */
export const Paused = story({ paused: true, pausedUntil: new Date("2026-12-19T10:00:00Z") });

/** Paused until the user resumes (SRC-20). */
export const PausedIndefinitely = story({ paused: true, pausedUntil: PAUSED_INDEFINITELY });

/** Checks have failed for more than a day (UPD-23). */
export const Failing = story({
  failure: {
    error: "not-reachable",
    detail: "The server answered 404 Not Found.",
    since: new Date("2026-12-03T08:00:00Z"),
  },
});

/** Without author or homepage. */
export const Plain = story({ author: null, homepage: null });

/** Offline: nothing can be changed (SRC-25). */
export const Offline = story({}, { offline: true });

/** A change is on its way: the controls keep the focus but ignore more. */
export const Busy = story({ autoUpdate: true }, { busy: true });

/** A change failed (SRC-19). */
export const Failed = story(
  {},
  { error: "notablia can't be reached right now. Please try again." },
);

/** An update waits, with a big change (UPD-21). */
export const UpdateWaiting = story({
  update: { versionId: "v2", added: 2, changed: 3, removed: 1, big: 1 },
});

/** Right after the update was accepted (UPD-21). */
export const UpToDate = story({}, { notice: "How notablia works is up to date." });

/** A source that describes itself, states its license and names the work it is based on (SRC-6, FEED-14, FEED-15). */
export const WithCredits = story({
  title: "Web security basics",
  url: "https://docs.notablia.dev/feeds/web-security-basics/learn.json",
  description: "The ten most critical risks to web applications, and how to prevent each one.",
  license: "CC-BY-SA-4.0",
  credits: [
    {
      title: "OWASP Top 10:2021",
      author: "OWASP Foundation",
      url: "https://owasp.org/Top10/",
      license: "CC-BY-SA-4.0",
    },
  ],
  itemCount: 20,
  policyCounts: { memorize: 10, reference: 10 },
});

const lessonTitles: [string, string][] = [
  ["What notablia is for", "Getting started"],
  ["Sources and feeds", "Getting started"],
  ["Sessions and ratings", "Learning"],
  ["Quotes come back", "Learning"],
];

/** A course halfway through, its next lesson the third. */
function course(paused: boolean): DeviceCourse {
  const lessons = lessonTitles.map(([title, unit], index) => ({
    feedId: "f1",
    itemId: `lesson-${index + 1}`,
    number: index + 1,
    title,
    unit,
    state:
      index < 2 ? ("finished" as const) : index === 2 ? ("next" as const) : ("locked" as const),
  }));
  return {
    feedId: "f1",
    title: "How notablia works",
    addedAt: now,
    paused,
    lessons,
    finished: 2,
    next: lessons[2] ?? null,
  };
}

const courseCounts = { study: 4, memorize: 13, resurface: 3, reference: 3 };

/** A course: its screen starts with its lessons (CRS-17). */
export const Course = story(
  { itemCount: 23, policyCounts: courseCounts },
  { course: course(false) },
);

/** A paused course: its next lesson can't be started (CRS-19). */
export const PausedCourse = story(
  {
    itemCount: 23,
    policyCounts: courseCounts,
    paused: true,
    pausedUntil: new Date("2026-12-19T10:00:00Z"),
  },
  { course: course(true) },
);
