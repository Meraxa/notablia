import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { revision } from "@notablia/feed";
import { describe, expect, it } from "vitest";
import {
  addFile,
  createSource,
  type HostedSource,
  handleRequest,
  MAX_FILE_BYTES,
  MAX_HOSTED_SOURCES,
  MAX_MEDIA_BYTES,
  MESSAGES,
  type MediaFile,
  type Store,
  soundType,
  TOKEN_MESSAGE,
  UPLOAD_MESSAGES,
  updateSource,
  type VersionToStore,
} from "../src/index.ts";
import { hostedSource, NO_AGENTS, NO_MEDIA } from "./stores.ts";

const USER = "u1";
const TOKEN = `notablia_${"ab".repeat(32)}`;
const PRODUCTION = "https://prod.backend.example";
const PREVIEW = "https://pr-1.backend.example";
const FEED = "11111111-2222-4333-8444-555555555555";

const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const mp3 = (text: string) => new Uint8Array(Buffer.from(`ID3${text}`));
const HELLO = mp3("hello");
const BYE = mp3("bye");

function memoryStore({
  hosted = [] as HostedSource[],
  files = [] as Array<[string, number]>,
  writes = true,
} = {}) {
  const has = new Map(files);
  const uploads: VersionToStore[] = [];
  const media: MediaFile[] = [];
  const events: string[] = [];
  const answers = { media: "stored" as Awaited<ReturnType<Store["storeMedia"]>> };
  const unused = async (): Promise<never> => {
    throw new Error("not called by uploads");
  };
  const store: Store = {
    ...NO_AGENTS,
    ...NO_MEDIA,
    recordPreview: async () => true,
    storeVersion: unused,
    isSubscribed: unused,
    recordCheck: unused,
    feedsToCheck: unused,
    recordFetch: unused,
    pendingSubscriptions: unused,
    versionItems: unused,
    acceptVersion: unused,
    accessTokenOwner: async (hash) => (hash === sha(Buffer.from(TOKEN)) ? USER : null),
    recordAgentWrite: async () => writes,
    hostedSources: async () => hosted,
    async deleteUnusedFeedData() {
      events.push("cleanup");
    },
    userMedia: async (_userId, hashes) =>
      new Map([...has].filter(([hash]) => hashes.includes(hash))),
    async storeMedia(_userId, file) {
      if (answers.media === "stored") {
        media.push(file);
        has.set(file.sha256, file.bytes.length);
      }
      return answers.media;
    },
    async storeUpload(version) {
      uploads.push(version);
      events.push("store");
      return {
        feedId: version.feedId ?? FEED,
        result: version.feedId ? "updated" : "added",
        changes: { added: version.items.length, changed: 0, removed: 0 },
      };
    },
  };
  return { store, uploads, media, events, answers };
}

async function send(
  store: Store,
  method: string,
  path: string,
  body?: Uint8Array<ArrayBuffer> | string,
  token = TOKEN,
) {
  const served: string[] = [];
  const response = await handleRequest(
    new Request(`https://mcp.example${path}`, {
      method,
      headers: { authorization: `Bearer ${token}` },
      ...(body === undefined ? {} : { body }),
    }),
    {
      verifier: { verify: async () => undefined },
      storeFor: (backend) => {
        served.push(backend);
        return store;
      },
      fetchFeed: async () => {
        throw new Error("no feed is fetched");
      },
      mcp: {
        backendFor: (branch) =>
          branch === null ? PRODUCTION : branch === "pr-1" ? PREVIEW : undefined,
        skill: "",
      },
      log: () => {},
    },
  );
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null, served, response };
}

/** A vocabulary list as vocabulary.mjs builds it: without revisions (HOST-3). */
function list(sounds: Array<Uint8Array | null>) {
  return {
    format: 1,
    source: { title: "English vocabulary", language: "en" },
    items: sounds.map((sound, index) => ({
      id: `word-${index}`,
      kind: "vocab",
      policy: "memorize",
      word: `word ${index}`,
      translation: `Wort ${index}`,
      language: "en",
      translationLanguage: "de",
      ...(sound ? { sound: { src: `sounds/${index}.mp3`, sha256: sha(sound) } } : {}),
    })),
  };
}

const gz = (json: unknown) => new Uint8Array(gzipSync(JSON.stringify(json)));

describe("MEDIA-3: recognizing a sound by its content", () => {
  const latin = (text: string) => new Uint8Array(Buffer.from(text, "latin1"));

  it("knows MP3, M4A, Ogg Opus and WebM Opus", () => {
    expect(soundType(mp3(""))).toBe("audio/mpeg");
    expect(soundType(latin("\xff\xfb\x90\x64"))).toBe("audio/mpeg"); // MPEG 1
    expect(soundType(latin("\xff\xf3\x40\xc0"))).toBe("audio/mpeg"); // MPEG 2, as Polly writes it
    expect(soundType(latin("\0\0\0\x20ftypM4A \0\0"))).toBe("audio/mp4");
    expect(soundType(latin(`OggS${"\0".repeat(24)}OpusHead`))).toBe("audio/ogg");
    expect(soundType(latin("\x1a\x45\xdf\xa3 webm A_OPUS"))).toBe("audio/webm");
  });

  it("refuses everything else, whatever it is called", () => {
    for (const other of [
      "",
      "\xff",
      "<!doctype html>",
      "\x89PNG\r\n\x1a\n",
      "\xff\xd8\xff\xe0", // JPEG
      "\xff\xf1\x50\x80", // AAC without a container
      "\0\0\0\x20ftypavif",
      `OggS${"\0".repeat(24)}\x01vorbis`,
      "\x1a\x45\xdf\xa3 webm V_VP9",
    ]) {
      expect(soundType(latin(other)), JSON.stringify(other)).toBeUndefined();
    }
  });
});

describe("UP-5: who uploads, and to which backend", () => {
  it("needs a valid access token on every path", async () => {
    const { store } = memoryStore();
    for (const [method, path] of [
      ["GET", "/upload"],
      ["POST", "/upload"],
      ["POST", "/upload/files"],
      ["PUT", `/upload/files/${sha(HELLO)}`],
    ] as const) {
      const body = method === "GET" ? undefined : HELLO;
      const answer = await send(store, method, path, body, `notablia_${"cd".repeat(32)}`);
      expect(answer.status, path).toBe(401);
      expect(answer.body).toEqual({ error: TOKEN_MESSAGE });
      expect(answer.response.headers.get("www-authenticate")).toBe("Bearer");
    }
  });

  it("goes to production, or to the preview its branch names", async () => {
    const { store } = memoryStore();
    expect((await send(store, "GET", "/upload")).served).toEqual([PRODUCTION]);
    expect((await send(store, "GET", "/upload?branch=pr-1")).served).toEqual([PREVIEW]);
    expect((await send(store, "GET", "/upload?branch=evil")).status).toBe(404);
  });

  it("answers other methods and paths with an error", async () => {
    const { store } = memoryStore();
    expect((await send(store, "DELETE", "/upload")).status).toBe(405);
    expect((await send(store, "GET", "/upload/files")).status).toBe(405);
    expect((await send(store, "GET", `/upload/files/${sha(HELLO)}`)).status).toBe(405);
    expect((await send(store, "PUT", "/upload/files/not-a-hash", HELLO)).status).toBe(404);
  });

  it("lists the sources an upload can update (UP-3)", async () => {
    const { store } = memoryStore({
      hosted: [
        hostedSource({ feedId: FEED, title: "English vocabulary", policyCounts: { memorize: 3 } }),
        hostedSource({ feedId: "f2", origin: "agent", acceptedVersionId: null }),
      ],
    });
    expect((await send(store, "GET", "/upload")).body.sources).toEqual([
      { id: FEED, title: "English vocabulary", origin: "file", added: true, items: 3 },
      { id: "f2", title: "Hokusai", origin: "agent", added: false, items: 1 },
    ]);
  });
});

describe("UP-6: which files are missing", () => {
  it("names each file the user doesn't have once, in the order given", async () => {
    const { store } = memoryStore({ files: [[sha(HELLO), 8]] });
    const files = [sha(BYE), sha(HELLO), sha(BYE), "0".repeat(64)];
    const answer = await send(store, "POST", "/upload/files", JSON.stringify({ files }));
    expect(answer).toMatchObject({
      status: 200,
      body: { missing: [sha(BYE), "0".repeat(64)] },
    });
  });

  it("asks nothing for a feed without files, and refuses anything but hashes", async () => {
    const { store } = memoryStore();
    const none = await send(store, "POST", "/upload/files", '{"files":[]}');
    expect(none.body).toEqual({ missing: [] });
    const tooMany = JSON.stringify({ files: Array(10_001).fill(sha(BYE)) });
    for (const body of ["", "null", "{}", '{"files":["x"]}', '{"files":[1]}', tooMany]) {
      const answer = await send(store, "POST", "/upload/files", body);
      expect(answer.status, body.slice(0, 40)).toBe(400);
      expect(answer.body).toEqual({ error: UPLOAD_MESSAGES.hashes });
    }
  });
});

describe("UP-7: taking a file", () => {
  it("stores it under its hash, with the type its content has", async () => {
    const { store, media } = memoryStore();
    const answer = await send(store, "PUT", `/upload/files/${sha(HELLO)}`, HELLO);
    expect(answer.status).toBe(204);
    expect(media).toEqual([{ sha256: sha(HELLO), type: "audio/mpeg", bytes: HELLO }]);
  });

  it("refuses a file with another hash, another type or more than 4 MB", async () => {
    const { store, media } = memoryStore();
    const html = new Uint8Array(Buffer.from("<!doctype html>"));
    const largest = new Uint8Array(MAX_FILE_BYTES);
    largest.set(HELLO);
    const tooBig = new Uint8Array(MAX_FILE_BYTES + 1);
    tooBig.set(HELLO);
    for (const [hash, bytes, status, message] of [
      [sha(BYE), HELLO, 422, UPLOAD_MESSAGES.hash],
      [sha(html), html, 422, UPLOAD_MESSAGES.notASound],
      [sha(tooBig), tooBig, 413, UPLOAD_MESSAGES.fileTooBig],
    ] as const) {
      const answer = await send(store, "PUT", `/upload/files/${hash}`, bytes);
      expect(answer).toMatchObject({ status, body: { error: message } });
    }
    expect(media).toEqual([]);
    expect((await send(store, "PUT", `/upload/files/${sha(largest)}`, largest)).status).toBe(204);
  });

  it("says when the user's unused files are too many, or the file is being deleted", async () => {
    const { store, answers } = memoryStore();
    answers.media = "full";
    const full = await send(store, "PUT", `/upload/files/${sha(HELLO)}`, HELLO);
    expect(full).toMatchObject({ status: 409, body: { error: UPLOAD_MESSAGES.full } });
    answers.media = "busy";
    const busy = await send(store, "PUT", `/upload/files/${sha(HELLO)}`, HELLO);
    expect(busy).toMatchObject({ status: 503, body: { error: UPLOAD_MESSAGES.busy } });
  });
});

describe("UP-8: storing the feed", () => {
  it("stores a new source for its owner, revisions filled in, and cleans up after it", async () => {
    const { store, uploads, events } = memoryStore({ files: [[sha(HELLO), 8]] });
    const feed = list([null, HELLO]);
    const answer = await send(store, "POST", "/upload", gz(feed));
    expect(answer).toMatchObject({
      status: 200,
      body: {
        source: FEED,
        title: "English vocabulary",
        result: "added",
        added: 2,
        changed: 0,
        removed: 0,
      },
    });
    const [version] = uploads;
    expect(version).toMatchObject({ url: null, owner: USER });
    expect(version?.feedId).toBeUndefined();
    // Only an item with a file names one.
    expect(version?.items[0]).not.toHaveProperty("media");
    expect(version?.items[1]).toMatchObject({
      revision: await revision(feed.items[1] as { kind: string }),
      media: [sha(HELLO)],
      content: { sound: { src: `media/${sha(HELLO)}`, sha256: sha(HELLO) } },
    });
    expect(events).toEqual(["store", "cleanup"]);
  });

  it("stores a version of the source it names, and only of the user's own", async () => {
    const { store, uploads } = memoryStore({ hosted: [hostedSource({ feedId: FEED })] });
    const answer = await send(store, "POST", `/upload?source=${FEED}`, gz(list([null])));
    expect(answer.body).toMatchObject({ source: FEED, result: "updated" });
    expect(uploads[0]?.feedId).toBe(FEED);
    for (const source of ["22222222-2222-4333-8444-555555555555", "nonsense", ""]) {
      const other = await send(store, "POST", `/upload?source=${source}`, gz(list([null])));
      expect(other).toMatchObject({ status: 404, body: { error: UPLOAD_MESSAGES.noSource } });
    }
    expect(uploads).toHaveLength(1);
  });

  it("MEDIA-13: stores nothing when a file is missing, and names the first", async () => {
    const { store, uploads } = memoryStore({ files: [[sha(HELLO), 8]] });
    const answer = await send(store, "POST", "/upload", gz(list([null, HELLO, BYE, BYE])));
    expect(answer).toMatchObject({
      status: 422,
      body: {
        error:
          "This feed has errors, so notablia can't store it. items[2].sound: notablia doesn't have this file. Upload it from its repository.",
      },
    });
    expect(uploads).toEqual([]);
  });

  it("MEDIA-4: refuses more than 200 MB of files, each counted once", async () => {
    const half = MAX_MEDIA_BYTES / 2;
    const fits = memoryStore({
      files: [
        [sha(HELLO), half],
        [sha(BYE), half],
      ],
    });
    const feed = gz(list([HELLO, BYE, HELLO]));
    expect((await send(fits.store, "POST", "/upload", feed)).status).toBe(200);
    const over = memoryStore({
      files: [
        [sha(HELLO), half],
        [sha(BYE), half + 1],
      ],
    });
    const answer = await send(over.store, "POST", "/upload", feed);
    expect(answer).toMatchObject({ status: 422, body: { error: MESSAGES.tooBig } });
  });

  it("refuses a broken feed, a 51st source and too many writes", async () => {
    const { store } = memoryStore();
    const broken = list([null]);
    (broken.items[0] as { word?: string }).word = undefined as never;
    expect((await send(store, "POST", "/upload", gz(broken))).body.error).toBe(
      "This feed has errors, so notablia can't store it. items[0].word is missing.",
    );
    expect((await send(store, "POST", "/upload", "not compressed")).status).toBe(422);
    const hosted = Array.from({ length: MAX_HOSTED_SOURCES }, (_, index) =>
      hostedSource({ feedId: index === 0 ? FEED : `f${index}` }),
    );
    const full = memoryStore({ hosted });
    expect(await send(full.store, "POST", "/upload", gz(list([null])))).toMatchObject({
      status: 409,
      body: { error: UPLOAD_MESSAGES.limit },
    });
    // One of the 50 still takes a new version.
    const update = await send(full.store, "POST", `/upload?source=${FEED}`, gz(list([null])));
    expect(update.status).toBe(200);
    const busy = memoryStore({ writes: false });
    expect(await send(busy.store, "POST", "/upload", gz(list([null])))).toMatchObject({
      status: 429,
      body: { error: MESSAGES.tooMany },
    });
  });
});

describe("the user's other ways to change hosted sources", () => {
  it("MEDIA-13: a file and an agent bring no files notablia doesn't have", async () => {
    const { store } = memoryStore();
    expect(await addFile(USER, gz(list([HELLO])), null, { store })).toEqual({
      ok: false,
      error: "invalid",
      detail: "items[0].sound: notablia doesn't have this file. Upload it from its repository.",
    });
    const created = await createSource({ userId: USER, store }, list([HELLO]));
    expect(created).toMatchObject({ ok: false, error: expect.stringContaining("items[0].sound") });
  });

  it("UP-9: neither a file nor an agent changes a source from a repository", async () => {
    const { store } = memoryStore({
      hosted: [hostedSource({ feedId: FEED, origin: "repository" })],
    });
    expect(await updateSource({ userId: USER, store }, FEED, { remove: ["a"] })).toEqual({
      ok: false,
      error: MESSAGES.repository,
    });
    expect(await addFile(USER, gz(list([null])), FEED, { store })).toEqual({
      ok: false,
      error: "not-found",
    });
  });
});
