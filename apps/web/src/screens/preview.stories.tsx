import type { SourcePreview } from "@/lib/sources";
import { messages } from "@/messages/en";
import { Preview, type PreviewState } from "./preview";

export default { title: "Screens / Preview" };

const noop = () => {};
const sample: SourcePreview = {
  feedId: "f1",
  versionId: "v1",
  url: "https://docs.notablia.dev/feeds/how-notablia-works/learn.json",
  title: "How notablia works",
  author: "notablia",
  homepage: "https://docs.notablia.dev/",
  description: null,
  license: null,
  credits: null,
  itemCount: 19,
  policyCounts: { memorize: 13, resurface: 3, reference: 3 },
  skippedCount: 0,
  alreadySubscribed: false,
};

type Extra = {
  adding?: boolean;
  error?: string;
  /** A new source from an agent (HOST-20). */
  waiting?: { discarding?: boolean; offline?: boolean };
};

function story(state: PreviewState, extra: Extra = {}) {
  return () => (
    <Preview
      state={state}
      adding={extra.adding ?? false}
      error={extra.error ?? null}
      onAdd={noop}
      onBack={noop}
      opened
      {...(extra.waiting && {
        onDiscard: noop,
        discarding: extra.waiting.discarding ?? false,
        offline: extra.waiting.offline ?? false,
      })}
    />
  );
}

/** The sample feed, its items counted by policy (SRC-6, SRC-10). */
export const Sample = story({ kind: "ready", preview: sample });

/** Some items can't be learned yet (SRC-6, FEED-5). */
export const Skipped = story({
  kind: "ready",
  preview: {
    ...sample,
    url: "https://example.com/learn.json",
    title: "Security notes",
    author: "Tim Groß",
    homepage: "https://example.com/",
    itemCount: 46,
    policyCounts: { memorize: 46 },
    skippedCount: 2,
  },
});

/** Without author and homepage. */
export const Minimal = story({
  kind: "ready",
  preview: { ...sample, author: null, homepage: null },
});

/** The user already has it: Back only (SRC-8). */
export const AlreadyAdded = story({
  kind: "ready",
  preview: { ...sample, alreadySubscribed: true },
});

export const Adding = story({ kind: "ready", preview: sample }, { adding: true });

export const AddFailed = story(
  { kind: "ready", preview: sample },
  { error: messages.addSource.errors.failed },
);

/** A common feed opens the preview at once and loads it there (CF-5). */
export const Loading = story({ kind: "loading" });

export const Failed = story({ kind: "failed", message: messages.addSource.errors.failed });

/** A course an agent wrote, from a file: its name stands where an address would be (HOST-2). */
const course: SourcePreview = {
  ...sample,
  url: null,
  title: "Hokusai",
  author: "Claude",
  homepage: null,
  description:
    "The life and work of Katsushika Hokusai, from Edo to the Great Wave, in twelve short lessons.",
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

export const FromAFile = story({ kind: "ready", preview: course, origin: "hokusai.json" });

/** The same file added before: Back only (HOST-5). */
export const FileAlreadyAdded = story({
  kind: "ready",
  preview: { ...course, alreadySubscribed: true },
  origin: "hokusai.json",
});

const fromAgent: PreviewState = {
  kind: "ready",
  preview: course,
  origin: messages.preview.writtenByAgent(new Date(2026, 11, 19)),
};

/** A new source an agent wrote: Discard and Add (HOST-20). */
export const FromAnAgent = story(fromAgent, { waiting: {} });

export const FromAnAgentAdding = story(fromAgent, { adding: true, waiting: {} });

export const FromAnAgentDiscarding = story(fromAgent, { waiting: { discarding: true } });

/** Discarding failed. */
export const FromAnAgentFailed = story(fromAgent, {
  error: messages.addSource.errors.failed,
  waiting: {},
});

/** Adding and discarding need a connection (SRC-11). */
export const FromAnAgentOffline = story(fromAgent, { waiting: { offline: true } });

/** A feed that describes itself, states its license and names the work it is based on (SRC-6, FEED-14, FEED-15). */
export const WithCredits = story({
  kind: "ready",
  preview: {
    ...sample,
    url: "https://docs.notablia.dev/feeds/web-security-basics/learn.json",
    title: "Web security basics",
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
  },
});
