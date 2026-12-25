import { Navigation } from "@/components/navigation";
import { SOURCE_DEFAULTS } from "@/lib/db";
import type { StartSource } from "@/lib/start";
import { Sources } from "./sources";
import { git, hokusai } from "./waiting-sources.sample";

export default { title: "Screens / Sources" };

const noop = () => {};

function source(
  feedId: string,
  title: string,
  itemCount: number,
  paused = false,
  update = false,
  lessons: StartSource["lessons"] = null,
): StartSource {
  return {
    feedId,
    versionId: `${feedId}-v1`,
    title,
    itemCount,
    url: `https://example.com/${feedId}/learn.json`,
    origin: null,
    addedAt: new Date("2026-12-10T12:00:00Z"),
    uploadedAt: null,
    author: null,
    homepage: null,
    description: null,
    license: null,
    credits: null,
    policyCounts: { memorize: itemCount },
    autoUpdate: SOURCE_DEFAULTS.autoUpdate,
    pausedUntil: paused ? new Date("2026-12-19T12:00:00Z") : null,
    paused,
    lastUpdate: null,
    failure: null,
    update: update ? { versionId: "v2", added: 2, changed: 1, removed: 0, big: 0 } : null,
    lessons,
  };
}

const three = [
  source("f1", "How notablia works", 15, false, true),
  source("f2", "Security notes", 48, true),
  source("f3", "Book notes", 212),
];

/** Three sources in the order they were added, one paused (SRC-9, SRC-20). */
export const Default = () => (
  <Navigation current="sources" onSelect={noop}>
    <Sources
      sources={three}
      waiting={[]}
      onOpenSource={noop}
      onOpenWaiting={noop}
      onAddSource={noop}
    />
  </Navigation>
);

/** Two new sources from agents wait, newest first, above the user's sources (HOST-18). */
export const NewFromYourAgent = () => (
  <Navigation current="sources" onSelect={noop} sourcesMarked>
    <Sources
      sources={three}
      waiting={[git, hokusai]}
      onOpenSource={noop}
      onOpenWaiting={noop}
      onAddSource={noop}
    />
  </Navigation>
);

/** The first source the user gets is one from an agent (HOST-18). */
export const OnlyNewFromYourAgent = () => (
  <Navigation current="sources" onSelect={noop} sourcesMarked>
    <Sources
      sources={[]}
      waiting={[hokusai]}
      onOpenSource={noop}
      onOpenWaiting={noop}
      onAddSource={noop}
    />
  </Navigation>
);

/** Right after a new source was discarded (HOST-21). */
export const Discarded = () => (
  <Navigation current="sources" onSelect={noop}>
    <Sources
      sources={three}
      waiting={[]}
      notice="Hokusai was discarded."
      onOpenSource={noop}
      onOpenWaiting={noop}
      onAddSource={noop}
    />
  </Navigation>
);

/** Right after a source was removed (SRC-23). */
export const Removed = () => (
  <Navigation current="sources" onSelect={noop}>
    <Sources
      sources={three.slice(1)}
      waiting={[]}
      notice="How notablia works was removed."
      onOpenSource={noop}
      onOpenWaiting={noop}
      onAddSource={noop}
    />
  </Navigation>
);

/** No sources yet (SRC-10). */
export const Empty = () => (
  <Navigation current="sources" onSelect={noop}>
    <Sources
      sources={[]}
      waiting={[]}
      onOpenSource={noop}
      onOpenWaiting={noop}
      onAddSource={noop}
    />
  </Navigation>
);

/** Courses say how far the user is (CRS-18). */
export const Courses = () => (
  <Navigation current="sources" onSelect={noop}>
    <Sources
      sources={[
        source("f1", "How notablia works", 23, false, false, { finished: 3, total: 4 }),
        source("f2", "Japanese kana", 120, false, false, { finished: 12, total: 12 }),
        source("f3", "Book notes", 212),
      ]}
      waiting={[]}
      onOpenSource={noop}
      onOpenWaiting={noop}
      onAddSource={noop}
    />
  </Navigation>
);
