import catalog from "virtual:common-feeds";

// The catalog of common feeds, built into the app from docs/feeds/
// (docs/architecture/common-feeds.md, CF-3; common-feeds.ts reads it).

/** A common feed as the catalog on Add a source lists it (CF-4). */
export interface CatalogFeed {
  /** Its address, as the docs site publishes it (CF-1). */
  url: string;
  title: string;
  description: string;
  itemCount: number;
}

/** Every common feed, ordered by title (CF-3). */
export const COMMON_FEEDS: readonly CatalogFeed[] = catalog;
