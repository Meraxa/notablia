import type { SourcePreview } from "@/lib/sources";
import { messages } from "@/messages/en";
import { Preview, type PreviewState } from "./preview";

export default { title: "Screens / Preview" };

const noop = () => {};
const sample: SourcePreview = {
  feedId: "f1",
  versionId: "v1",
  url: "https://docs.notablia.dev/sample/learn.json",
  title: "How notablia works",
  author: "notablia",
  homepage: "https://docs.notablia.dev/",
  itemCount: 19,
  policyCounts: { memorize: 13, resurface: 3, reference: 3 },
  skippedCount: 0,
  alreadySubscribed: false,
};

function story(state: PreviewState, extra: { adding?: boolean; error?: string } = {}) {
  return () => (
    <Preview
      state={state}
      adding={extra.adding ?? false}
      error={extra.error ?? null}
      onAdd={noop}
      onBack={noop}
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

/** The sample feed opens the preview at once and loads it there (SRC-10). */
export const Loading = story({ kind: "loading" });

export const Failed = story({ kind: "failed", message: messages.addSource.errors.failed });
