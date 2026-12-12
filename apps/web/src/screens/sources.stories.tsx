import { Navigation } from "@/components/navigation";
import { SOURCE_DEFAULTS } from "@/lib/db";
import type { StartSource } from "@/lib/start";
import { Sources } from "./sources";

export default { title: "Screens / Sources" };

const noop = () => {};

function source(feedId: string, title: string, itemCount: number, paused = false): StartSource {
  return {
    feedId,
    title,
    itemCount,
    url: `https://example.com/${feedId}/learn.json`,
    author: null,
    homepage: null,
    policyCounts: { memorize: itemCount },
    autoUpdate: SOURCE_DEFAULTS.autoUpdate,
    pausedUntil: paused ? new Date("2026-12-19T12:00:00Z") : null,
    paused,
    lastUpdate: null,
    failure: null,
  };
}

const three = [
  source("f1", "How notablia works", 15),
  source("f2", "Security notes", 48, true),
  source("f3", "Book notes", 212),
];

/** Three sources in the order they were added, one paused (SRC-9, SRC-20). */
export const Default = () => (
  <Navigation current="sources" onSelect={noop}>
    <Sources sources={three} onOpenSource={noop} onAddSample={noop} onAddSource={noop} />
  </Navigation>
);

/** Right after a source was removed (SRC-23). */
export const Removed = () => (
  <Navigation current="sources" onSelect={noop}>
    <Sources
      sources={three.slice(1)}
      notice="How notablia works was removed."
      onOpenSource={noop}
      onAddSample={noop}
      onAddSource={noop}
    />
  </Navigation>
);

/** No sources yet (SRC-10). */
export const Empty = () => (
  <Navigation current="sources" onSelect={noop}>
    <Sources sources={[]} onOpenSource={noop} onAddSample={noop} onAddSource={noop} />
  </Navigation>
);
