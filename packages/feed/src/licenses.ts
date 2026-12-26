// The SPDX License List that `source.license` and `source.credits[].license`
// come from (FEED-14). docs/architecture/feed-format.md
import ids from "spdx-license-ids/index.json" with { type: "json" };

const LICENSES: ReadonlySet<string> = new Set(ids);

/** Whether `id` is on the SPDX License List, written as the list writes it (FEED-14). */
export function isLicense(id: string): boolean {
  return LICENSES.has(id);
}

export { licenseUrl } from "./license-url.ts";
