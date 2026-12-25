import { Navigation } from "@/components/navigation";
import type { StartSource } from "@/lib/start";
import { Updates } from "./updates";

export default { title: "Screens / Updates" };

const noop = () => {};

function source(feedId: string, title: string, update: StartSource["update"]): StartSource {
  return {
    feedId,
    versionId: `${feedId}-v1`,
    title,
    itemCount: 19,
    url: `https://example.com/${feedId}/learn.json`,
    origin: null,
    addedAt: new Date("2026-12-10T12:00:00Z"),
    uploadedAt: null,
    author: null,
    homepage: null,
    description: null,
    license: null,
    credits: null,
    policyCounts: { memorize: 19 },
    autoUpdate: false,
    pausedUntil: null,
    paused: false,
    lastUpdate: null,
    failure: null,
    update,
    lessons: null,
  };
}

const two = [
  source("f1", "How notablia works", { versionId: "v2", added: 2, changed: 3, removed: 1, big: 1 }),
  source("f2", "Security notes", { versionId: "v5", added: 0, changed: 1, removed: 0, big: 0 }),
];

function story(
  sources: readonly StartSource[],
  extra: { offline?: boolean; updating?: string; notice?: string } = {},
) {
  return () => (
    <Navigation current="today" onSelect={noop} sourcesMarked={sources.length > 0}>
      <Updates
        sources={sources}
        offline={extra.offline ?? false}
        updating={extra.updating ?? null}
        notice={extra.notice ?? null}
        onBack={noop}
        onShowChanges={noop}
        onUpdate={noop}
        onUpdateAll={noop}
        onBackToToday={noop}
      />
    </Navigation>
  );
}

/** Two sources with updates, and Update all (UPD-21). */
export const Two = story(two);

/** One source left, after the other was updated. */
export const OneLeft = story(two.slice(1), { notice: "How notablia works is up to date." });

/** Updating all of them. */
export const UpdatingAll = story(two, { updating: "all" });

/** Everything is up to date. */
export const Done = story([], { notice: "Security notes is up to date." });

/** Offline: nothing can be updated (UPD-14). */
export const Offline = story(two, { offline: true });
