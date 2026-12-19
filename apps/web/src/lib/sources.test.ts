import { gunzipSync } from "node:zlib";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { backend } from "./backend";
import { PAUSED_INDEFINITELY } from "./db";
import {
  homepageHost,
  MAX_FILE_BYTES,
  pauseUntil,
  previewFile,
  previewSource,
  removeSubscription,
  setAutoUpdate,
  setPause,
  sourcesEndpoint,
} from "./sources";

vi.mock("./backend", () => ({ backend: vi.fn() }));

const token = vi.fn();

beforeEach(() => {
  token.mockReset().mockResolvedValue({ data: { token: "jwt" }, error: null });
  vi.mocked(backend).mockReturnValue({ auth: { token } } as unknown as ReturnType<typeof backend>);
});

function answer(status: number, body: unknown) {
  return vi.fn(async () => Response.json(body, { status }));
}

describe("sourcesEndpoint", () => {
  it("joins the function's address and a path with one slash", () => {
    const base = "https://abc.lambda-url.eu-west-1.on.aws";
    expect(sourcesEndpoint("/preview", base)).toBe(`${base}/preview`);
    // The stack's output ends in a slash; "//preview" is a path the function doesn't know.
    expect(sourcesEndpoint("/preview", `${base}/`)).toBe(`${base}/preview`);
  });
});

describe("previewSource", () => {
  it("sends the address with the user's token (SRC-1)", async () => {
    const send = answer(200, { title: "Notes" });
    const result = await previewSource("  https://example.com/learn.json ", send);
    expect(result).toEqual({ ok: true, preview: { title: "Notes" } });
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(sourcesEndpoint("/preview"));
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer jwt");
    expect(JSON.parse(init.body as string)).toEqual({ url: "https://example.com/learn.json" });
  });

  it("passes on the function's errors and their reasons", async () => {
    expect(await previewSource("x", answer(400, { error: "invalid-url" }))).toEqual({
      ok: false,
      error: "invalid-url",
    });
    expect(
      await previewSource("x", answer(422, { error: "not-reachable", detail: "It timed out." })),
    ).toEqual({ ok: false, error: "not-reachable", detail: "It timed out." });
    expect(await previewSource("x", answer(429, { error: "rate-limited" }))).toEqual({
      ok: false,
      error: "rate-limited",
    });
  });

  it.each([
    ["an unknown error", answer(500, { error: "failed" })],
    ["no JSON", vi.fn(async () => new Response("<html>", { status: 502 }))],
    ["a 401", answer(401, { error: "unauthorized" })],
    ["a reason without its error", answer(422, { error: "invalid" })],
    [
      "no connection",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    ],
  ])("counts %s as notablia not being reachable (SRC-19)", async (_, send) => {
    expect(await previewSource("https://example.com/learn.json", send)).toEqual({
      ok: false,
      error: "failed",
    });
  });

  it("doesn't call the function without a token", async () => {
    token.mockResolvedValue({ data: null, error: { message: "no session" } });
    const send = answer(200, {});
    expect(await previewSource("https://example.com/learn.json", send)).toEqual({
      ok: false,
      error: "failed",
    });
    expect(send).not.toHaveBeenCalled();
  });
});

describe("previewFile", () => {
  const text = JSON.stringify({ format: 1, source: { title: "Hokusai" }, items: [] });

  it("HOST-2: sends the file compressed with gzip, with the user's token", async () => {
    const send = answer(200, { title: "Hokusai", url: null });
    const result = await previewFile(
      new Blob([text], { type: "application/json" }),
      undefined,
      send,
    );
    expect(result).toEqual({ ok: true, preview: { title: "Hokusai", url: null } });
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(sourcesEndpoint("/file"));
    const headers = new Headers(init.headers);
    expect(headers.get("authorization")).toBe("Bearer jwt");
    expect(headers.get("content-type")).toBe("application/gzip");
    expect(gunzipSync(new Uint8Array(init.body as ArrayBuffer)).toString("utf8")).toBe(text);
  });

  it("HOST-7: names the source a newer file is for", async () => {
    const send = answer(200, { title: "Hokusai", accepted: false });
    await previewFile(new Blob([text]), "0f8fad5b-d9cb-469f-a165-70867728950e", send);
    const [url] = send.mock.calls[0] as unknown as [string];
    expect(url).toBe(sourcesEndpoint("/file?feed=0f8fad5b-d9cb-469f-a165-70867728950e"));
  });

  it("SRC-17: refuses a file over 5 MB without sending it, and counts a 413 the same", async () => {
    const send = answer(200, {});
    const big = new Blob([new Uint8Array(MAX_FILE_BYTES + 1)]);
    expect(await previewFile(big, undefined, send)).toEqual({ ok: false, error: "too-big" });
    expect(send).not.toHaveBeenCalled();
    const refused = vi.fn(async () => new Response("Request Entity Too Large", { status: 413 }));
    expect(await previewFile(new Blob([text]), undefined, refused)).toEqual({
      ok: false,
      error: "too-big",
    });
  });

  it("HOST-2, HOST-4: passes on the function's errors", async () => {
    for (const [status, body] of [
      [409, { error: "too-many-files" }],
      [422, { error: "not-a-feed" }],
      [422, { error: "invalid", detail: "items[3].term is missing." }],
    ] as const) {
      expect(await previewFile(new Blob([text]), undefined, answer(status, body))).toEqual({
        ok: false,
        ...body,
      });
    }
  });
});

describe("SRC-20 to SRC-25, UPD-17: changing a subscription", () => {
  /** A backend that records the change and answers with `error`. */
  function changes(error: { message: string } | null = null) {
    const calls: Array<{ op: string; values?: unknown; column: string; value: string }> = [];
    const table = {
      update: (values: unknown) => ({
        eq: async (column: string, value: string) => {
          calls.push({ op: "update", values, column, value });
          return { error };
        },
      }),
      delete: () => ({
        eq: async (column: string, value: string) => {
          calls.push({ op: "delete", column, value });
          return { error };
        },
      }),
    };
    vi.mocked(backend).mockReturnValue({ from: () => table } as unknown as ReturnType<
      typeof backend
    >);
    return calls;
  }

  it("switches Update automatically", async () => {
    const calls = changes();
    await setAutoUpdate("f1", true);
    expect(calls).toEqual([
      { op: "update", values: { auto_update: true }, column: "feed_id", value: "f1" },
    ]);
  });

  it("pauses for a week, a month or until the user resumes, and resumes", async () => {
    const now = new Date("2026-12-12T10:00:00Z");
    expect(pauseUntil("week", now)).toEqual(new Date("2026-12-19T10:00:00Z"));
    expect(pauseUntil("month", now)).toEqual(new Date("2027-01-11T10:00:00Z"));
    expect(pauseUntil("indefinitely", now)).toBe(PAUSED_INDEFINITELY);

    const calls = changes();
    await setPause("f1", pauseUntil("week", now));
    await setPause("f1", PAUSED_INDEFINITELY);
    await setPause("f1", null);
    expect(calls.map((call) => call.values)).toEqual([
      { paused_until: "2026-12-19T10:00:00.000Z" },
      { paused_until: "infinity" },
      { paused_until: null },
    ]);
  });

  it("removes a subscription", async () => {
    const calls = changes();
    await removeSubscription("f1");
    expect(calls).toEqual([{ op: "delete", column: "feed_id", value: "f1" }]);
  });

  it("rejects when the backend refuses or can't be reached", async () => {
    changes({ message: "offline" });
    await expect(setAutoUpdate("f1", false)).rejects.toThrow("offline");
    await expect(removeSubscription("f1")).rejects.toThrow("offline");
  });
});

describe("FEED-7: a homepage link", () => {
  it("names the host of an https homepage, and nothing else", () => {
    expect(homepageHost("https://docs.notablia.dev/sample/")).toBe("docs.notablia.dev");
    expect(homepageHost("http://example.com/")).toBeNull();
    expect(homepageHost("not a url")).toBeNull();
    expect(homepageHost(null)).toBeNull();
  });
});
