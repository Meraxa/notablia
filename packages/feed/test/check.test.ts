import { describe, expect, it } from "vitest";
import { checkFeed, type FeedCheck, revision } from "../src/index.ts";

async function concept(id: string, term = `Term ${id}`, body = `Body of ${id}.`) {
  return {
    id,
    kind: "concept",
    policy: "memorize",
    term,
    body,
    revision: await revision({ kind: "concept", term, body }),
  };
}

async function feed(overrides: Record<string, unknown> = {}) {
  return {
    format: 1,
    source: {
      title: "How notablia works",
      author: "notablia",
      homepage: "https://docs.notablia.dev/",
      language: "en",
    },
    items: [await concept("spaced-repetition"), await concept("fsrs")],
    ...overrides,
  };
}

function problem(result: FeedCheck) {
  if (result.ok) throw new Error("expected the feed to be refused");
  return result.problem;
}

async function invalid(json: unknown): Promise<string> {
  const found = problem(await checkFeed(json));
  if (found.kind !== "invalid") throw new Error(`expected invalid, got ${found.kind}`);
  return found.message;
}

describe("FEED-1: the schema", () => {
  it("accepts a valid feed and returns its learnable items in feed order", async () => {
    const result = await checkFeed(await feed());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.learnable.map((item) => item.id)).toEqual(["spaced-repetition", "fsrs"]);
    expect(result.skipped).toBe(0);
    expect(result.contentHash).toMatch(/^sha256:[0-9a-f]{64}$/);
  });

  it("accepts a feed without the optional fields", async () => {
    const minimal = await feed({ source: { title: "T", language: "de-CH" } });
    expect((await checkFeed(minimal)).ok).toBe(true);
  });

  it("ignores fields whose names start with x-", async () => {
    const base = await feed();
    const extended = {
      ...base,
      "x-built-by": "astro",
      source: { ...base.source, "x-repo": "notes" },
      items: base.items.map((item) => ({ ...item, "x-file": `notes/${item.id}.md` })),
    };
    expect((await checkFeed(extended)).ok).toBe(true);
  });

  it("refuses unknown fields", async () => {
    expect(await invalid(await feed({ extra: true }))).toBe("extra isn't allowed.");
    const withField = await feed();
    withField.items = [{ ...(withField.items[0] as object), color: "red" } as never];
    expect(await invalid(withField)).toBe("items[0].color isn't allowed.");
  });

  it("names a missing field", async () => {
    const missing = await feed();
    const { term: _term, ...rest } = missing.items[1] as Record<string, unknown>;
    missing.items[1] = rest as never;
    expect(await invalid(missing)).toBe("items[1].term is missing.");
    expect(await invalid(await feed({ source: { title: "T" } }))).toBe(
      "source.language is missing.",
    );
  });

  it("names a field of the wrong type", async () => {
    expect(await invalid(await feed({ items: {} }))).toBe("items should be a list.");
  });

  it("refuses an empty or too long term", async () => {
    const empty = await feed({ items: [await concept("a", "")] });
    expect(await invalid(empty)).toBe("items[0].term is empty.");
    const long = await feed({ items: [await concept("a", "x".repeat(201))] });
    expect(await invalid(long)).toBe("items[0].term is longer than 200 characters.");
  });

  it("refuses an invalid language tag", async () => {
    const wrong = await feed({ source: { title: "T", language: "english language" } });
    expect(await invalid(wrong)).toBe("source.language isn't a language tag such as en or de.");
  });
});

describe("FEED-2: item IDs", () => {
  it("accepts IDs from a-z, 0-9, -, _, . and /", async () => {
    expect(
      (await checkFeed(await feed({ items: [await concept("notes/fsrs_v6.1-intro")] }))).ok,
    ).toBe(true);
  });

  it("refuses an ID with other characters or a bad start", async () => {
    for (const id of ["Spaced", "-a", "a b", "x".repeat(129), ""]) {
      expect(await invalid(await feed({ items: [await concept(id)] }))).toMatch(
        /^items\[0\]\.id isn't a valid item ID/,
      );
    }
  });

  it("refuses two items with the same ID", async () => {
    const twice = await feed({
      items: [await concept("a"), await concept("b"), await concept("a")],
    });
    expect(await invalid(twice)).toBe('items[2].id repeats items[0].id, "a".');
  });
});

describe("FEED-3: limits", () => {
  it("refuses more than 10,000 items as too big", async () => {
    const item = await concept("a");
    const many = await feed({ items: Array.from({ length: 10_001 }, () => item) });
    expect(problem(await checkFeed(many))).toEqual({ kind: "too-big" });
  });
});

describe("FEED-4: format versions", () => {
  it("refuses a newer format without checking it against format 1", async () => {
    expect(problem(await checkFeed({ format: 2, anything: true }))).toEqual({
      kind: "newer-format",
      format: 2,
    });
  });

  it("calls JSON without format not a feed", async () => {
    for (const json of [{ title: "web page" }, [], "text", null, 1]) {
      expect(problem(await checkFeed(json))).toEqual({ kind: "not-a-feed" });
    }
  });

  it("refuses a format that isn't a known version", async () => {
    expect(await invalid(await feed({ format: 0 }))).toBe("format must be 1.");
  });
});

describe("FEED-5: items notablia can't learn yet", () => {
  it("keeps them in the feed, leaves them out of learning and counts them", async () => {
    // A kind of a later milestone; and a concept can't resurface.
    const unknown = {
      id: "v",
      kind: "later",
      policy: "memorize",
      revision: `sha256:${"0".repeat(64)}`,
      word: "…",
    };
    const resurfacedConcept = { ...(await concept("c")), policy: "resurface" };
    const result = await checkFeed(
      await feed({ items: [await concept("a"), unknown, resurfacedConcept] }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.feed.items).toHaveLength(3);
    expect(result.learnable.map((item) => item.id)).toEqual(["a"]);
    expect(result.skipped).toBe(2);
  });

  it("still needs their ID, kind, policy and a revision of the right form", async () => {
    const unknown = { id: "v", kind: "later", policy: "memorize", revision: "abc" };
    expect(await invalid(await feed({ items: [unknown] }))).toBe(
      "items[0].revision isn't a revision: sha256: followed by 64 lowercase hex digits.",
    );
    expect(await invalid(await feed({ items: [{ id: "v", kind: "later" }] }))).toBe(
      "items[0].policy is missing.",
    );
  });
});

describe("FEED-6: revisions are recomputed", () => {
  it("refuses a concept whose revision doesn't match its content", async () => {
    const item = await concept("a");
    const wrong = await feed({ items: [{ ...item, body: "Changed after hashing." }] });
    expect(await invalid(wrong)).toBe("items[0].revision doesn't match the item's content.");
  });

  it("accepts a revision computed from differently formatted content", async () => {
    const item = await concept("a", "Term", "One  two");
    const reformatted = await feed({ items: [{ ...item, body: "One two  \n" }] });
    expect((await checkFeed(reformatted)).ok).toBe(true);
  });
});

describe("FEED-7: https addresses", () => {
  it("refuses a homepage or item URL that doesn't use https", async () => {
    const homepage = await feed({
      source: { title: "T", language: "en", homepage: "http://example.com" },
    });
    expect(await invalid(homepage)).toBe(
      "source.homepage must be an address that starts with https://.",
    );
    const url = await feed({ items: [{ ...(await concept("a")), url: "javascript:alert(1)" }] });
    expect(await invalid(url)).toBe("items[0].url must be an address that starts with https://.");
  });

  it("doesn't check links inside a body", async () => {
    const link = await feed({ items: [await concept("a", "T", "[link](http://example.com)")] });
    expect((await checkFeed(link)).ok).toBe(true);
  });
});

describe("FEED-14: licenses", () => {
  it("accepts SPDX identifiers for the source and its credits", async () => {
    const base = await feed();
    const licensed = {
      ...base,
      source: {
        ...base.source,
        license: "CC-BY-SA-4.0",
        credits: [{ title: "OWASP Top 10:2021", license: "CC-BY-SA-4.0" }],
      },
    };
    expect((await checkFeed(licensed)).ok).toBe(true);
  });

  it("refuses a license that isn't on the SPDX list, or isn't written as the list writes it", async () => {
    const base = await feed();
    for (const license of ["CC-BY-5.0", "cc-by-4.0", "Creative Commons"]) {
      expect(await invalid({ ...base, source: { ...base.source, license } })).toBe(
        "source.license isn't an SPDX license identifier, such as CC-BY-4.0.",
      );
    }
  });

  it("names the credit whose license isn't on the SPDX list", async () => {
    const base = await feed();
    const credits = [
      { title: "A", license: "MIT" },
      { title: "B", license: "Public domain" },
    ];
    expect(await invalid({ ...base, source: { ...base.source, credits } })).toBe(
      "source.credits[1].license isn't an SPDX license identifier, such as CC-BY-4.0.",
    );
  });
});

describe("FEED-15: credits", () => {
  it("accepts a credit with only a title", async () => {
    const base = await feed();
    const credited = { ...base, source: { ...base.source, credits: [{ title: "A book" }] } };
    expect((await checkFeed(credited)).ok).toBe(true);
  });

  it("refuses a credit without a title, with an address that isn't https, or with unknown fields", async () => {
    const base = await feed();
    const withCredits = (credits: unknown[]) => ({ ...base, source: { ...base.source, credits } });
    expect(await invalid(withCredits([{ author: "Someone" }]))).toBe(
      "source.credits[0].title is missing.",
    );
    expect(await invalid(withCredits([{ title: "A", url: "http://example.com/" }]))).toBe(
      "source.credits[0].url must be an address that starts with https://.",
    );
    expect(await invalid(withCredits([{ title: "A", year: 2021 }]))).toBe(
      "source.credits[0].year isn't allowed.",
    );
  });

  it("refuses more than 20 credits", async () => {
    const base = await feed();
    const credits = Array.from({ length: 21 }, (_, index) => ({ title: `Work ${index}` }));
    expect(await invalid({ ...base, source: { ...base.source, credits } })).toBe(
      "source.credits has more than 20 entries.",
    );
  });

  it("refuses a description over 200 characters", async () => {
    const base = await feed();
    const description = "a".repeat(201);
    expect(await invalid({ ...base, source: { ...base.source, description } })).toBe(
      "source.description is longer than 200 characters.",
    );
  });
});
