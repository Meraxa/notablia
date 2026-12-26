// Kept apart from licenses.ts so the app can link a license without bundling
// the SPDX list or the checks (FEED-14).

/** The page of a license on the SPDX website, which the app links to (FEED-14). */
export function licenseUrl(id: string): string {
  return `https://spdx.org/licenses/${id}.html`;
}
