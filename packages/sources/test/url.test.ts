import { describe, expect, it } from "vitest";
import { normalizeFeedUrl, parseFeedUrl } from "../src/index.ts";

describe("SRC-2: feed URLs", () => {
  it("accepts https addresses, trimmed", () => {
    expect(parseFeedUrl("  https://example.com/learn.json ")?.href).toBe(
      "https://example.com/learn.json",
    );
  });

  it("refuses other schemes, credentials, non-strings and over-long addresses", () => {
    for (const input of [
      "http://example.com/learn.json",
      "ftp://example.com/learn.json",
      "javascript:alert(1)",
      "example.com/learn.json",
      "https://user:secret@example.com/learn.json",
      "https://token@example.com/learn.json",
      `https://example.com/${"a".repeat(2000)}`,
      "",
      42,
      undefined,
    ]) {
      expect(parseFeedUrl(input), String(input)).toBeUndefined();
    }
  });

  it("allows http on the device itself only when the local server allows local feeds", () => {
    expect(parseFeedUrl("http://localhost:4000/learn.json")).toBeUndefined();
    const local = { allowLocalFeeds: true };
    expect(parseFeedUrl("http://localhost:4000/learn.json", local)?.host).toBe("localhost:4000");
    expect(parseFeedUrl("http://127.0.0.1:4000/learn.json", local)).toBeDefined();
    expect(parseFeedUrl("http://example.com/learn.json", local)).toBeUndefined();
  });
});

describe("SRC-7: normalized URLs", () => {
  const normal = (text: string) => normalizeFeedUrl(new URL(text));

  it("lowercases scheme and host, drops the default port and the fragment", () => {
    expect(normal("HTTPS://Docs.Notablia.DEV:443/sample/learn.json#top")).toBe(
      "https://docs.notablia.dev/sample/learn.json",
    );
  });

  it("keeps the path's case, other ports and the query", () => {
    expect(normal("https://example.com:8443/Notes/learn.json?v=1")).toBe(
      "https://example.com:8443/Notes/learn.json?v=1",
    );
  });
});
