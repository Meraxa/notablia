// The subpath keeps the feed checks and their schema validator out of the app.
import { exportFeed, exportFileName, type StoredVersion } from "@notablia/feed/export";
import { backend } from "./backend";
import { allItems, dataApi, type SourcesApi } from "./downloads";

// Exporting a source from a file as learn.json (HOST-11).

/** A version's format and source fields, as the Data API reads them. */
export type VersionFields = Pick<StoredVersion, "format" | "source">;

/** Reads a version's format and source fields through the Data API (DATA-2). */
export async function readVersion(versionId: string): Promise<VersionFields> {
  const { data, error } = await backend()
    .from("feed_versions")
    .select("format, title, author, homepage, language, description, license, credits")
    .eq("id", versionId);
  if (error) throw new Error(error.message);
  const [row] = (data ?? []) as Array<{ format: number } & StoredVersion["source"]>;
  if (!row) throw new Error(`version ${versionId} not found`);
  const { format, ...source } = row;
  return { format, source };
}

/** A file to save: its name and text. */
export interface SourceFile {
  name: string;
  text: string;
}

/**
 * The file of a source's version (HOST-11): its fields and items as the Data
 * API reads them, built with `@notablia/feed`, and named after its title.
 */
export async function sourceFile(
  feedId: string,
  versionId: string,
  api: SourcesApi = dataApi,
  read: (versionId: string) => Promise<VersionFields> = readVersion,
): Promise<SourceFile> {
  const [version, items] = await Promise.all([read(versionId), allItems(api, feedId, versionId)]);
  const feed = exportFeed({
    ...version,
    items: items.map(({ itemId, kind, policy, url, revision, content }) => ({
      id: itemId,
      kind,
      policy,
      url,
      revision,
      content,
    })),
  });
  return { name: exportFileName(version.source.title), text: `${JSON.stringify(feed, null, 2)}\n` };
}

/** How long a saved file's address stays valid: long enough for every browser to start saving. */
const REVOKE_AFTER_MS = 60_000;

/** Saves a file to the device, as the browser saves downloads. */
export function saveFile({ name, text }: SourceFile, page: Document = document): void {
  const href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = page.createElement("a");
  link.href = href;
  link.download = name;
  link.hidden = true;
  page.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), REVOKE_AFTER_MS);
}
