import { SourceItemsCard } from "@/components/source-items-card";
import type { DeviceCourse } from "@/lib/courses";
import { PAUSED_INDEFINITELY } from "@/lib/db";
import type { SourceLearning } from "@/lib/session";
import { browseRows } from "@/lib/source-items";
import { wordRow } from "@/lib/source-items.sample";
import type { StartSource } from "@/lib/start";
import type { SourceFiles } from "@/lib/use-source-files";
import { InPanel } from "./in-panel.sample";
import { SourceScreen } from "./source";

export default { title: "Screens / Source" };

const noop = () => {};
const now = new Date("2026-12-12T10:00:00Z");

const sample: StartSource = {
  feedId: "f1",
  versionId: "v1",
  title: "How notablia works",
  itemCount: 19,
  url: "https://docs.notablia.dev/feeds/how-notablia-works/learn.json",
  origin: null,
  addedAt: new Date("2026-12-10T12:00:00Z"),
  uploadedAt: null,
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
  sort: "notes",
  states: null,
  today: 0,
};

function story(
  source: Partial<StartSource>,
  extra: {
    offline?: boolean;
    busy?: boolean;
    error?: string;
    notice?: string;
    course?: DeviceCourse;
    exportError?: string;
    files?: SourceFiles;
    learning?: SourceLearning;
    loadingLearning?: boolean;
    showItems?: boolean;
    startOver?: "ready" | "busy";
  } = {},
) {
  return () => (
    <InPanel>
      <SourceScreen
        source={{ ...sample, ...source }}
        now={now}
        offline={extra.offline ?? false}
        busy={extra.busy ?? false}
        error={extra.error ?? null}
        onBack={noop}
        learning={extra.learning}
        loadingLearning={extra.loadingLearning}
        items={extra.showItems ? <VocabularyItems /> : null}
        onLearn={noop}
        onShowChanges={noop}
        onUpdate={noop}
        notice={extra.notice ?? null}
        onAutoUpdateChange={noop}
        onPause={noop}
        onResume={noop}
        onRemove={noop}
        startOver={
          extra.startOver
            ? {
                loss: () => ({ schedules: 306, lessons: 0, marks: 40 }),
                onStartOver: noop,
                busy: extra.startOver === "busy",
              }
            : null
        }
        course={extra.course ?? null}
        onOpenLesson={noop}
        onUpdateFromFile={noop}
        onExport={noop}
        exportError={extra.exportError ?? null}
        files={extra.files ?? null}
      />
    </InPanel>
  );
}

/** No mixed count, but its own round is ready (SRC-27). */
export const Default = story({}, { learning: { kind: "ready", count: 6 } });

export const LearnExtra = story(
  { title: "English vocabulary", sort: "vocabulary" },
  { learning: { kind: "extra", count: 10 } },
);

export const LearnOneExtraItem = story(
  { title: "Field notes on software architecture, operations and long-running systems" },
  { learning: { kind: "extra", count: 1 } },
);

export const NextReview = story({}, { learning: { kind: "none", next: { when: "tomorrow" } } });

export const NothingReady = story({}, { learning: { kind: "none", next: null } });

export const LoadingLearning = story({}, { loadingLearning: true });

/** Updating automatically, with its last update (UPD-13, UPD-17). */
export const UpdatesAutomatically = story({
  autoUpdate: true,
  lastUpdate: { at: new Date("2026-12-12T08:00:00Z"), added: 3, changed: 2, removed: 1 },
});

/** Something was learned in it: Start over (SRC-47). */
export const CanStartOver = story(
  {},
  { learning: { kind: "ready", count: 6 }, startOver: "ready" },
);

/** Offline, starting over still works, and nothing else does (SRC-25). */
export const CanStartOverOffline = story({}, { offline: true, startOver: "ready" });

/** Thousands of items take a few seconds (SRC-48). */
export const StartingOver = story({}, { startOver: "busy" });

/** Paused for a week (SRC-20). */
export const Paused = story(
  { paused: true, pausedUntil: new Date("2026-12-19T10:00:00Z") },
  { learning: { kind: "ready", count: 6 } },
);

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

/** Offline: learning works, but nothing can be changed (SRC-25, SRC-27). */
export const Offline = story({}, { offline: true, learning: { kind: "ready", count: 1 } });

/** A change is on its way: the controls keep the focus but ignore more. */
export const Busy = story({ autoUpdate: true }, { busy: true });

/** A change failed (SRC-19). */
export const Failed = story(
  {},
  { error: "notablia can't be reached right now. Please try again." },
);

/** An update waits, with a big change (UPD-21). */
export const UpdateWaiting = story(
  { update: { versionId: "v2", added: 2, changed: 3, removed: 1, big: 1 } },
  { learning: { kind: "extra", count: 4 } },
);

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

/** A course in progress, with the next lesson ready. */
function course(paused: boolean, titles = lessonTitles, finished = 2): DeviceCourse {
  const lessons = titles.map(([title, unit], index) => ({
    feedId: "f1",
    itemId: `lesson-${index + 1}`,
    number: index + 1,
    title,
    unit,
    picture: null,
    state:
      index < finished
        ? ("finished" as const)
        : index === finished
          ? ("next" as const)
          : ("locked" as const),
  }));
  return {
    feedId: "f1",
    title: "How notablia works",
    addedAt: now,
    paused,
    lessons,
    finished,
    next: lessons[finished] ?? null,
  };
}

const courseCounts = { study: 4, memorize: 13, resurface: 3, reference: 3 };

/** A short course so Continue and the secondary Learn fit in the viewport (CRS-17, SRC-27). */
export const Course = story(
  { itemCount: 21, policyCounts: { ...courseCounts, study: 2 }, author: null, homepage: null },
  { course: course(false, lessonTitles.slice(0, 2), 1), learning: { kind: "ready", count: 3 } },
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

/** A course an agent wrote, added from a file (HOST-6). */
const fromFile: Partial<StartSource> = {
  title: "Hokusai",
  url: null,
  origin: "file",
  addedAt: new Date("2026-12-18T09:00:00Z"),
  author: "Claude",
  homepage: null,
  description:
    "The life and work of Katsushika Hokusai, from Edo to the Great Wave, in twelve short lessons.",
  license: null,
  credits: [
    {
      title: "Hokusai",
      author: "Wikipedia contributors",
      url: "https://en.wikipedia.org/wiki/Hokusai",
      license: "CC-BY-SA-4.0",
    },
  ],
  itemCount: 41,
  policyCounts: { study: 12, memorize: 26, resurface: 2, reference: 1 },
};

/** A source from a file: when it was added, Update from a file and Export (HOST-6). */
export const FromAFile = story(fromFile);

/** A source from a file after a newer file was accepted (HOST-8, UPD-13). */
export const FromAFileUpToDate = story(
  {
    ...fromFile,
    lastUpdate: { at: new Date("2026-12-19T08:00:00Z"), added: 2, changed: 1, removed: 0 },
  },
  { notice: "Hokusai is up to date." },
);

/** A newer file waits after Back in the changes view (HOST-9). */
export const FromAFileUpdateWaiting = story({
  ...fromFile,
  update: { versionId: "v2", added: 2, changed: 1, removed: 0, big: 0 },
});

/** The chosen file isn't a feed: the error shows below the buttons (HOST-7). */
export const FromAFileInvalid = story(fromFile, { error: "This file isn't a notablia feed." });

/** Checking a newer file, or exporting: the buttons keep the focus but do nothing. */
export const FromAFileBusy = story(fromFile, { busy: true });

/** Export failed (HOST-11). */
export const FromAFileExportFailed = story(fromFile, {
  exportError: "notablia can't be reached right now. Please try again.",
});

/** Offline: nothing can be changed or exported (SRC-25, HOST-6). */
export const FromAFileOffline = story(fromFile, { offline: true });

/** A course from a file starts with its lessons, like any course (HOST-6, CRS-17). */
export const FromAFileCourse = story(fromFile, {
  course: { ...course(false), title: "Hokusai", addedAt: new Date("2026-12-18T09:00:00Z") },
});

/** A source an agent created: when it did, and the same buttons as from a file (HOST-6). */
export const FromAnAgent = story({
  ...fromFile,
  origin: "agent",
  addedAt: new Date("2026-12-19T09:00:00Z"),
});

/** The agent changed it: the change waits like any update (HOST-9, MCP-16). */
export const FromAnAgentUpdateWaiting = story({
  ...fromFile,
  origin: "agent",
  addedAt: new Date("2026-12-19T09:00:00Z"),
  update: { versionId: "v2", added: 2, changed: 1, removed: 0, big: 0 },
});

/** A list its private repository uploads (UP-9, UP-11). */
const fromRepository: Partial<StartSource> = {
  title: "English vocabulary",
  url: null,
  origin: "repository",
  addedAt: new Date("2026-12-18T09:00:00Z"),
  uploadedAt: new Date("2026-12-25T09:00:00Z"),
  author: null,
  homepage: null,
  description: "English words and phrases with their German translations.",
  itemCount: 6096,
  policyCounts: { memorize: 6096 },
  autoUpdate: true,
};

const vocabulary = browseRows(
  Array.from({ length: 6000 }, (_, i) => wordRow(i)),
  new Map(),
);
const browseVocabulary = { ...fromRepository, itemCount: 6000, policyCounts: { memorize: 6000 } };

function VocabularyItems() {
  return (
    <SourceItemsCard
      kind="list"
      text=""
      state="all"
      counts={{
        ...vocabulary.counts,
        neverAsked: vocabulary.neverAsked,
        all: vocabulary.rows.length,
      }}
      rows={vocabulary.rows}
      limit={50}
      onText={noop}
      onState={noop}
      onOpen={noop}
      onMore={noop}
      onSelect={noop}
    />
  );
}

/** SRC-28: Items and its filter show under the settings when the panel opens on a laptop. */
export const BrowseVocabulary = story(
  { ...browseVocabulary, url: "https://example.com/vocabulary/learn.json", origin: null },
  { showItems: true, learning: { kind: "ready", count: 6 } },
);

export const BrowseRepository = story(
  { ...browseVocabulary, lastUpdate: { at: now, added: 12, changed: 1, removed: 0 } },
  { showItems: true, learning: { kind: "ready", count: 6 } },
);

/** When it was last uploaded, and Update automatically, on, with Export (UP-9, UP-11). */
export const FromARepository = story({
  ...fromRepository,
  lastUpdate: { at: new Date("2026-12-25T09:00:00Z"), added: 12, changed: 1, removed: 0 },
});

/** Its sounds are arriving (MEDIA-14). */
export const SoundsArriving = story(fromRepository, {
  files: { onDevice: 1240, total: 6096, what: "sounds", rest: "arriving" },
});

/** On a mobile connection, most sounds wait (MEDIA-14). */
export const SoundsWaiting = story(fromRepository, {
  files: { onDevice: 180, total: 6096, what: "sounds", rest: "waiting" },
});

/** A list whose words have pictures too (MEDIA-14). */
export const FilesWaiting = story(fromRepository, {
  files: { onDevice: 1240, total: 12030, what: "both", rest: "waiting" },
});

/** The device has no room for the rest (MEDIA-15). */
export const SoundsWithoutRoom = story(fromRepository, {
  files: { onDevice: 1240, total: 6096, what: "sounds", rest: "noRoom" },
});

/** Update automatically is off, and an upload waits (UP-11, UPD-7). */
export const FromARepositoryUpdateWaiting = story({
  ...fromRepository,
  autoUpdate: false,
  update: { versionId: "v2", added: 12, changed: 1, removed: 0, big: 0 },
});

/** Offline: nothing can be changed or exported (SRC-25). */
export const FromARepositoryOffline = story(fromRepository, { offline: true });
