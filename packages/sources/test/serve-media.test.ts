import { describe, expect, it } from "vitest";
import {
  type HandlerDeps,
  handleRequest,
  MAX_MEDIA_ANSWER_BYTES,
  MAX_MEDIA_REQUEST,
  type MediaHeader,
} from "../src/index.ts";
import { NO_MCP } from "./stores.ts";
import { memoryStore, mp3, sha, USER, webp } from "./upload-store.ts";

const BACKEND = "https://prod.backend.example";

/** An MP3 of this many bytes. */
function sized(bytes: number, name: string) {
  const file = new Uint8Array(bytes);
  file.set(mp3(name));
  return file;
}

/** Asks for files as the app does; `has` are the user's, by hash. */
async function ask(has: Uint8Array[], files: unknown, overrides: Partial<HandlerDeps> = {}) {
  const { store } = memoryStore({ files: has.map((file) => [sha(file), file.length]) });
  const byHash = new Map(has.map((file) => [sha(file), file]));
  store.readMedia = async (hash) => {
    const file = byHash.get(hash);
    if (!file || file.length === 0) throw new Error("gone from the bucket");
    return file;
  };
  const logged: string[] = [];
  const response = await handleRequest(
    new Request("https://sources.example/media", {
      method: "POST",
      body: JSON.stringify({ files }),
    }),
    {
      verifier: { verify: async () => ({ userId: USER, backend: BACKEND }) },
      storeFor: () => store,
      fetchFeed: async () => {
        throw new Error("no feed is fetched");
      },
      mcp: NO_MCP,
      log: (message) => logged.push(message),
      ...overrides,
    },
  );
  return { response, logged };
}

/** Takes an answer apart, as the app does. */
async function read(response: Response) {
  const bytes = Buffer.from(await response.arrayBuffer());
  const length = bytes.readUInt32BE(0);
  const header = JSON.parse(bytes.subarray(4, 4 + length).toString()) as MediaHeader;
  let at = 4 + length;
  const files = header.files.map((file) => {
    const content = new Uint8Array(bytes.subarray(at, at + file.bytes));
    at += file.bytes;
    return { ...file, content };
  });
  expect(at).toBe(bytes.length);
  return { files, missing: header.missing };
}

describe("MEDIA-9: files for the user's device", () => {
  const [a, b, picture] = [mp3("a"), mp3("bb"), webp("a wave")];

  it("come together in one answer, each with its type, and name those the user doesn't have", async () => {
    const other = sha(mp3("someone else's"));
    const { response } = await ask([a, b, picture], [sha(b), other, sha(a), sha(picture), sha(b)]);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await read(response)).toEqual({
      files: [
        { sha256: sha(b), type: "audio/mpeg", bytes: b.length, content: b },
        { sha256: sha(a), type: "audio/mpeg", bytes: a.length, content: a },
        { sha256: sha(picture), type: "image/webp", bytes: picture.length, content: picture },
      ],
      missing: [other],
    });
  });

  it("leave out what doesn't fit, which isn't missing, and fill up with smaller ones", async () => {
    const half = sized(MAX_MEDIA_ANSWER_BYTES / 2, "half");
    const more = sized(MAX_MEDIA_ANSWER_BYTES / 2 + 1, "more");
    const largest = sized(MAX_MEDIA_ANSWER_BYTES, "largest");
    const first = await read((await ask([half, more, a], [half, more, a].map(sha))).response);
    expect(first.files.map(({ sha256 }) => sha256)).toEqual([sha(half), sha(a)]);
    expect(first.missing).toEqual([]);
    // Even the largest file fits when it is asked for first.
    const next = await read((await ask([largest, a], [largest, a].map(sha))).response);
    expect(next.files.map(({ sha256 }) => sha256)).toEqual([sha(largest)]);
  });

  it("don't wait for one that can't be read", async () => {
    const gone = new Uint8Array(0);
    const { response, logged } = await ask([gone, a], [sha(gone), sha(a)]);
    const { files, missing } = await read(response);
    expect(files).toHaveLength(1);
    expect(missing).toEqual([sha(gone)]);
    expect(logged).toEqual([`reading media/${sha(gone)} failed`]);
  });

  it("need a signed-in user and a list of up to 200 hashes", async () => {
    const signedOut = await ask([a], [sha(a)], { verifier: { verify: async () => undefined } });
    expect(signedOut.response.status).toBe(401);
    const most = Array.from({ length: MAX_MEDIA_REQUEST }, (_, i) => sha(mp3(String(i))));
    expect((await ask([], most)).response.status).toBe(200);
    for (const files of [undefined, [], ["x"], [1], [...most, sha(a)]]) {
      expect((await ask([a], files)).response.status, JSON.stringify(files)).toBe(400);
    }
  });
});
