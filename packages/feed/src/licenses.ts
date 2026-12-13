// The SPDX License List that `source.license` and `source.credits[].license`
// come from (FEED-14). docs/architecture/feed-format.md
import ids from "spdx-license-ids/index.json" with { type: "json" };

const LICENSES: ReadonlySet<string> = new Set(ids);

/** Whether `id` is on the SPDX License List, written as the list writes it (FEED-14). */
export function isLicense(id: string): boolean {
  return LICENSES.has(id);
}

/** The page of a license on the SPDX website, which the app links to (FEED-14). */
export function licenseUrl(id: string): string {
  return `https://spdx.org/licenses/${id}.html`;
}
