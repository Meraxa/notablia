import { Navigation } from "@/components/navigation";
import { SOURCE_DEFAULTS } from "@/lib/db";
import type { StartSource } from "@/lib/start";
import { Sources } from "./sources";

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
    addedAt: new Date("2026-12-10T12:00:00Z"),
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
    <Sources sources={three} onOpenSource={noop} onAddSource={noop} />
  </Navigation>
);

/** Right after a source was removed (SRC-23). */
export const Removed = () => (
  <Navigation current="sources" onSelect={noop}>
    <Sources
      sources={three.slice(1)}
      notice="How notablia works was removed."
      onOpenSource={noop}
      onAddSource={noop}
    />
  </Navigation>
);

/** No sources yet (SRC-10). */
export const Empty = () => (
  <Navigation current="sources" onSelect={noop}>
    <Sources sources={[]} onOpenSource={noop} onAddSource={noop} />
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
      onOpenSource={noop}
      onAddSource={noop}
    />
  </Navigation>
);
