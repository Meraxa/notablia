import { checkFeed, type FeedItem, fillRevisions } from "@notablia/feed";
import { describe, expect, it, vi } from "vitest";
import type { ItemRow } from "./db";
import type { SourcesApi } from "./downloads";
import { sourceFile, type VersionFields } from "./export";

vi.mock("./backend", () => ({ backend: vi.fn() }));

/** A course as an agent wrote it, with the revisions notablia filled in (HOST-3). */
async function written() {
  const feed = {
    format: 1,
    source: {
      title: "Hokusai: the Great Wave",
      author: "Claude",
      language: "en",
      credits: [
        {
          title: "Hokusai",
          author: "Wikipedia contributors",
          url: "https://en.wikipedia.org/wiki/Hokusai",
          license: "CC-BY-SA-4.0",
        },
      ],
    },
    items: [
      {
        id: "lessons/born-in-edo",
        kind: "lesson",
        policy: "study",
        title: "Born in Edo",
        steps: [
          { type: "text", body: "Hokusai was born in **Edo** in 1760." },
          { type: "practice", item: "edo" },
        ],
        url: "https://en.wikipedia.org/wiki/Hokusai",
      },
      { id: "edo", kind: "concept", policy: "memorize", term: "Edo", body: "Old Tokyo." },
    ],
  };
  await fillRevisions(feed);
  const check = await checkFeed(feed);
  if (!check.ok) throw new Error("the sample feed doesn't pass its checks");
  return check;
}

/** The version as the Data API sends it back: null for each field the feed left out. */
function stored(
  items: readonly FeedItem[],
  feedId: string,
): {
  version: VersionFields;
  api: SourcesApi;
} {
  const rows: ItemRow[] = items.map((item, position) => {
    const { id, kind, policy, url, revision, ...content } = item as FeedItem & {
      url?: string;
      revision: string;
    };
    return { feedId, itemId: id, position, revision, kind, policy, content, url: url ?? null };
  });
  return {
    version: {
      format: 1,
      source: {
        title: "Hokusai: the Great Wave",
        author: "Claude",
        homepage: null,
        language: "en",
        description: null,
        license: null,
        credits: [
          {
            title: "Hokusai",
            author: "Wikipedia contributors",
            url: "https://en.wikipedia.org/wiki/Hokusai",
            license: "CC-BY-SA-4.0",
          },
        ],
      },
    },
    api: {
      subscriptions: async () => ({ accepted: [], waiting: [] }),
      policies: async () => [],
      items: async (_feedId, _versionId, offset, limit) => rows.slice(offset, offset + limit),
    },
  };
}

describe("HOST-11: exporting a source from a file", () => {
  it("builds a file that passes the checks with the version's content hash, named after its title", async () => {
    const original = await written();
    const { version, api } = stored(original.feed.items, "f1");
    const read = vi.fn(async () => version);

    const file = await sourceFile("f1", "v1", api, read);

    expect(read).toHaveBeenCalledWith("v1");
    expect(file.name).toBe("hokusai-the-great-wave.json");
    const check = await checkFeed(JSON.parse(file.text));
    expect(check.ok && check.contentHash).toBe(original.contentHash);
    // Fields the feed left out stay out of the file.
    expect(JSON.parse(file.text).source).not.toHaveProperty("homepage");
  });
});
