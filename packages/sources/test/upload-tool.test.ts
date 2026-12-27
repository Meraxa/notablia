// The tool that uploads a repository's feed (docs/architecture/uploads.md, UP-1
// to UP-4), run as a user runs it: copied into a repository, against the
// function's real answers with a store in memory.
import { spawn } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { type HostedSource, handleRequest, TOKEN_MESSAGE, UPLOAD_MESSAGES } from "../src/index.ts";
import { hostedSource } from "./stores.ts";
import { FEED, memoryStore, mp3, sha, TOKEN, webp } from "./upload-store.ts";

const TOOL = fileURLToPath(
  new URL("../../../.agents/skills/notablia-feed/scripts/upload.mjs", import.meta.url),
);
const TITLE = "English vocabulary";
const OTHER = "22222222-2222-4333-8444-555555555555";

const cleanUp: Array<() => void> = [];
afterEach(() => {
  for (const undo of cleanUp.splice(0)) undo();
});

type Store = ReturnType<typeof memoryStore>;
type Answer = { status: number; body: string };

/** The function on a port of its own; `instead` answers some requests in its place. */
async function serve({ store }: Store, instead?: (request: string) => Answer | undefined) {
  const requests: string[] = [];
  const server: Server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const request = `${req.method} ${req.url}`;
    requests.push(request);
    const other = instead?.(request);
    if (other) return res.writeHead(other.status).end(other.body);
    const response = await handleRequest(
      new Request(new URL(req.url ?? "/", "http://localhost"), {
        method: req.method ?? "GET",
        headers: { authorization: req.headers.authorization ?? "" },
        ...(req.method === "GET" ? {} : { body: Buffer.concat(chunks) }),
      }),
      {
        verifier: { verify: async () => undefined },
        storeFor: () => store,
        fetchFeed: async () => {
          throw new Error("no feed is fetched");
        },
        mcp: { backendFor: () => "http://backend.example", skill: "" },
        log: () => {},
      },
    );
    return res.writeHead(response.status).end(await response.text());
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  cleanUp.push(() => server.close());
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}/upload`, requests };
}

const word = (id: string, sound?: Uint8Array) => ({
  id,
  kind: "vocab",
  policy: "memorize",
  word: id,
  translation: `de ${id}`,
  language: "en",
  translationLanguage: "de",
  ...(sound ? { sound: { src: `sounds/${id}.mp3`, sha256: sha(sound) } } : {}),
});

type Sounds = Record<string, Uint8Array>;

/** A repository with a built list whose words have these sounds. */
function repository(sounds: Sounds = {}, source?: string) {
  const root = mkdtempSync(path.join(tmpdir(), "upload-"));
  cleanUp.push(() => rmSync(root, { recursive: true }));
  copyFileSync(TOOL, path.join(root, "upload.mjs"));
  mkdirSync(path.join(root, "sounds"));
  mkdirSync(path.join(root, "images"));
  for (const [id, sound] of Object.entries(sounds)) {
    writeFileSync(path.join(root, "sounds", `${id}.mp3`), sound);
  }
  const items = [word("plain"), ...Object.entries(sounds).map(([id, sound]) => word(id, sound))];
  const feed = { format: 1, source: { title: TITLE, language: "en" }, items };
  const at = (name: string) => path.join(root, name);
  writeFileSync(at("learn.json"), JSON.stringify(feed));
  if (source) writeFileSync(at("notablia.json"), JSON.stringify({ source }));

  /** Runs the tool from another folder; `answers` are typed into a terminal. */
  function run(url: string, args: string[] = [], { token = TOKEN, answers = "" } = {}) {
    const env = { ...process.env, NOTABLIA_URL: url, NOTABLIA_TOKEN: token };
    const command = [process.execPath, at("upload.mjs"), ...args];
    // `script` gives the tool a terminal, as only then it asks.
    const child = answers
      ? spawn("script", ["-qec", command.join(" "), "/dev/null"], { cwd: tmpdir(), env })
      : spawn(command[0] as string, command.slice(1), { cwd: tmpdir(), env });
    return new Promise<{ status: number | null; stdout: string; stderr: string }>((resolve) => {
      let stdout = "";
      let stderr = "";
      let left = answers.split("\n").filter(Boolean);
      child.stdout.on("data", (data) => {
        stdout += data;
        const [answer, ...rest] = left;
        // One answer for each question, once it is asked.
        if (answer !== undefined && String(data).includes("Update which one?")) {
          left = rest;
          child.stdin.write(`${answer}\n`);
        }
      });
      child.stderr.on("data", (data) => {
        stderr += data;
      });
      child.on("close", (status) => resolve({ status, stdout, stderr }));
      if (!answers) child.stdin.end();
    });
  }
  return {
    run,
    remove: (name: string) => rmSync(at(name)),
    write: (name: string, text: string | Uint8Array) => writeFileSync(at(name), text),
    /** The source notablia.json names, or null without the file. */
    named: () =>
      existsSync(at("notablia.json"))
        ? JSON.parse(readFileSync(at("notablia.json"), "utf8")).source
        : null,
  };
}

const mine = (overrides: Partial<HostedSource> = {}) =>
  hostedSource({ feedId: FEED, title: TITLE, policyCounts: { memorize: 12 }, ...overrides });

describe("UP-1, UP-2, UP-4: an upload", () => {
  it("sends the files notablia lacks, then the feed, and names the new source", async () => {
    const [a, b] = [mp3("a"), mp3("b")];
    const store = memoryStore({ files: [[sha(a), a.length]] });
    const { url, requests } = await serve(store);
    // Two words can share a recording.
    const repo = repository({ a, b, c: b });
    const run = await repo.run(url);
    expect(run).toEqual({
      status: 0,
      stderr: "",
      stdout: [
        "Sending 1 sound …",
        `${TITLE}: 4 new, 0 changed, 0 removed, 1 sound uploaded.`,
        "notablia.json now names the source. Commit it.",
        "",
      ].join("\n"),
    });
    expect(requests).toEqual([
      "GET /upload",
      "POST /upload/files",
      `PUT /upload/files/${sha(b)}`,
      "POST /upload",
    ]);
    expect(store.media.map(({ sha256 }) => sha256)).toEqual([sha(b)]);
    expect(repo.named()).toBe(FEED);
  });

  it("updates the source notablia.json names, whatever its title is by now", async () => {
    const store = memoryStore({ hosted: [mine({ title: "Words" }), mine({ feedId: OTHER })] });
    const { url, requests } = await serve(store);
    const run = await repository({}, FEED).run(url);
    expect(run).toMatchObject({
      status: 0,
      stdout: `${TITLE}: 1 new, 0 changed, 0 removed.\n`,
    });
    // Nothing to ask for, and no file to send.
    expect(requests).toEqual([`POST /upload?source=${FEED}`]);
  });

  it("says when nothing changed, and when the changes wait", async () => {
    for (const [result, stdout] of [
      ["unchanged", `${TITLE}: Nothing changed.\n`],
      [
        "waits",
        `${TITLE}: 1 new, 2 changed, 0 removed.\nUpdate automatically is off, so the changes wait for you in notablia.\n`,
      ],
    ] as const) {
      const store = memoryStore({ hosted: [mine()] });
      const changes =
        result === "waits"
          ? { added: 1, changed: 2, removed: 0 }
          : { added: 0, changed: 0, removed: 0 };
      store.store.storeUpload = async () => ({ feedId: FEED, result, changes });
      const { url } = await serve(store);
      expect(await repository({}, FEED).run(url)).toMatchObject({ status: 0, stdout });
    }
  });

  it("keeps the rest of an address with a branch, for previews", async () => {
    const { url, requests } = await serve(memoryStore({ hosted: [mine()] }));
    expect((await repository({}, FEED).run(`${url}?branch=pr-1`)).status).toBe(0);
    expect(requests).toEqual([`POST /upload?branch=pr-1&source=${FEED}`]);
  });
});

describe("MEDIA-1, UP-4: pictures", () => {
  const picture = (file: Uint8Array, name: string) => ({
    src: `images/${name}.webp`,
    sha256: sha(file),
    alt: "A picture.",
  });
  const course = (first: Uint8Array, second: Uint8Array) =>
    JSON.stringify({
      format: 1,
      source: { title: TITLE, language: "en" },
      items: [
        {
          id: "lessons/wave",
          kind: "lesson",
          policy: "study",
          title: "The wave",
          steps: [{ type: "text", body: "Look.", image: picture(first, "wave") }],
        },
        {
          id: "print",
          kind: "concept",
          policy: "memorize",
          term: "Print",
          body: "A copy.",
          image: picture(second, "print"),
        },
      ],
    });

  it("sends those of concepts and of a lesson's steps too", async () => {
    const [wave, print] = [webp("wave"), webp("print")];
    const store = memoryStore();
    const { url } = await serve(store);
    const repo = repository();
    repo.write("images/wave.webp", wave);
    repo.write("images/print.webp", print);
    repo.write("learn.json", course(wave, print));
    const run = await repo.run(url);
    expect(run).toMatchObject({ status: 0, stderr: "" });
    expect(run.stdout).toContain("Sending 2 files …\n");
    expect(run.stdout).toContain("0 removed, 2 files uploaded.\n");
    expect(store.media.map(({ type }) => type)).toEqual(["image/webp", "image/webp"]);
    expect(store.uploads[0]?.items.map(({ media }) => media)).toEqual([[sha(wave)], [sha(print)]]);
  });

  it("stops at one that is missing or over 2 MB", async () => {
    const big = new Uint8Array(2 * 1024 * 1024 + 1);
    big.set(webp(""));
    const repo = repository();
    repo.write("images/print.webp", big);
    repo.write("learn.json", course(webp("wave"), big));
    const { url, requests } = await serve(memoryStore());
    expect((await repo.run(url)).stderr).toBe(
      "images/wave.webp is missing.\nimages/print.webp is larger than 2 MB, the most for a picture.\n",
    );
    expect(requests).toEqual([]);
  });
});

describe("UP-6: a list with more files than one question takes", () => {
  // Writing and reading 5,001 files takes a busy CI machine longer than the usual 5 seconds.
  it("asks in several, and sends only what is missing", { timeout: 20_000 }, async () => {
    const files = Object.fromEntries(
      Array.from({ length: 5001 }, (_, n) => [`w${n}`, mp3(`sound ${n}`)]),
    );
    const last = files.w5000 as Uint8Array;
    const has = Object.values(files).filter((file) => file !== last);
    const store = memoryStore({ files: has.map((file) => [sha(file), file.length]) });
    const { url, requests } = await serve(store);
    expect((await repository(files).run(url, ["--new"])).status).toBe(0);
    expect(requests).toEqual([
      "POST /upload/files",
      "POST /upload/files",
      `PUT /upload/files/${sha(last)}`,
      "POST /upload",
    ]);
  });
});

describe("UP-13: --review", () => {
  it("asks for the user's review, and says what it waits for", async () => {
    const store = memoryStore({ hosted: [mine()] });
    const { url, requests } = await serve(store);
    const added = await repository().run(url, ["--new", "--review"]);
    expect(added.stdout).toContain("It waits in notablia until you add it.\n");
    const changed = await repository({}, FEED).run(url, ["--review"]);
    expect(changed.stdout).toContain("It waits in notablia until you accept it.\n");
    expect(requests).toEqual(["POST /upload?review=1", `POST /upload?source=${FEED}&review=1`]);
    expect(store.reviews).toEqual([true, true]);
  });
});

describe("UP-3: which source, without notablia.json", () => {
  const agent = mine({ feedId: OTHER, origin: "agent" });
  const unrelated = mine({ feedId: "f3", title: "Hokusai" });

  it("takes the only one with the title where nobody can answer", async () => {
    const store = memoryStore({ hosted: [unrelated, mine()] });
    const { url } = await serve(store);
    const repo = repository();
    expect((await repo.run(url)).status).toBe(0);
    expect(store.uploads[0]?.feedId).toBe(FEED);
    expect(repo.named()).toBe(FEED);
  });

  it("stops at several with the title where nobody can answer, and names them", async () => {
    const store = memoryStore({ hosted: [mine(), agent] });
    const { url } = await serve(store);
    const repo = repository();
    const { status, stderr } = await repo.run(url);
    expect(status).toBe(1);
    expect(stderr).toContain(`${FEED} (file)`);
    expect(stderr).toContain(`${OTHER} (agent)`);
    expect(stderr).toContain("Name the right one in notablia.json");
    expect(store.uploads).toEqual([]);
    expect(repo.named()).toBeNull();
  });

  it("asks in a terminal, until the answer is one of the sources", async () => {
    const store = memoryStore({ hosted: [mine(), agent] });
    const { url } = await serve(store);
    const run = await repository().run(url, [], { answers: "3\n2\n" });
    expect(run.stdout).toContain("1. from a file, 12 items");
    expect(run.stdout).toContain("2. from an agent, 12 items");
    expect(run.status).toBe(0);
    expect(store.uploads[0]?.feedId).toBe(OTHER);
  });

  it("adds a new source when the user says so", async () => {
    const store = memoryStore({ hosted: [mine()] });
    const { url } = await serve(store);
    expect((await repository().run(url, [], { answers: "new\n" })).status).toBe(0);
    expect(store.uploads[0]?.feedId).toBeUndefined();
  });

  it("takes --source and --new as the answer", async () => {
    const store = memoryStore({ hosted: [mine(), agent] });
    const { url, requests } = await serve(store);
    expect((await repository().run(url, ["--source", OTHER])).status).toBe(0);
    expect((await repository().run(url, ["--new"])).status).toBe(0);
    expect(store.uploads.map(({ feedId }) => feedId)).toEqual([OTHER, undefined]);
    expect(requests).not.toContain("GET /upload");
    expect((await repository().run(url, ["--new", "--source", OTHER])).status).toBe(1);
    expect((await repository().run(url, ["--old"])).stderr).toContain("--old");
  });
});

describe("UP-4: reasons to stop", () => {
  it("sends nothing while a file is missing, changed or too big, and names each", async () => {
    const { url, requests } = await serve(memoryStore());
    const big = new Uint8Array(4 * 1024 * 1024 + 1);
    const repo = repository({ gone: mp3("gone"), other: mp3("other"), big }, FEED);
    repo.remove("sounds/gone.mp3");
    repo.write("sounds/other.mp3", mp3("changed"));
    expect(await repo.run(url)).toEqual({
      status: 1,
      stdout: "",
      stderr: [
        "sounds/gone.mp3 is missing.",
        "sounds/other.mp3 isn't the file learn.json names. Build learn.json again.",
        "sounds/big.mp3 is larger than 4 MB.",
        "",
      ].join("\n"),
    });
    expect(requests).toEqual([]);
  });

  it("names what is missing to start: the feed, its title or the token", async () => {
    const { url, requests } = await serve(memoryStore());
    const repo = repository({}, FEED);
    expect((await repo.run(url, [], { token: "" })).stderr).toContain("NOTABLIA_TOKEN is empty.");
    repo.write("learn.json", "{}");
    expect((await repo.run(url)).stderr).toContain("isn't a notablia feed");
    repo.write("learn.json", "{");
    expect((await repo.run(url)).stderr).toContain("learn.json isn't valid JSON");
    repo.remove("learn.json");
    expect((await repo.run(url)).stderr).toContain("learn.json is missing.");
    expect(requests).toEqual([]);
  });

  it("shows notablia's own words for a wrong token and a removed source", async () => {
    const { url } = await serve(memoryStore({ hosted: [mine()] }));
    const token = `notablia_${"cd".repeat(32)}`;
    expect(await repository({}, FEED).run(url, [], { token })).toMatchObject({
      status: 1,
      stderr: `${TOKEN_MESSAGE}\n`,
    });
    expect(await repository({}, OTHER).run(url)).toMatchObject({
      status: 1,
      stderr: `${UPLOAD_MESSAGES.noSource}\n`,
    });
  });

  const [a, b] = [mp3("a"), mp3("b")];
  const triesOf = (requests: string[], file: Uint8Array) =>
    requests.filter((request) => request.endsWith(sha(file))).length;

  it("tries a failed file again", async () => {
    const store = memoryStore({ hosted: [mine()] });
    let failures = 1;
    const { url, requests } = await serve(store, (request) =>
      request.endsWith(sha(a)) && failures-- > 0 ? { status: 503, body: "{}" } : undefined,
    );
    expect((await repository({ a, b }, FEED).run(url)).status).toBe(0);
    expect(triesOf(requests, a)).toBe(2);
    expect(store.uploads).toHaveLength(1);
  });

  // The tool waits 1 and then 2 seconds before it gives up, so this test and the next take longer.
  it("stops after three tries, and goes on from there at the next upload", async () => {
    const store = memoryStore({ hosted: [mine()] });
    const down = await serve(store, (request) =>
      request.endsWith(sha(a))
        ? { status: 503, body: JSON.stringify({ error: UPLOAD_MESSAGES.busy }) }
        : undefined,
    );
    const repo = repository({ a, b }, FEED);
    expect(await repo.run(down.url)).toMatchObject({
      status: 1,
      stderr: `sounds/a.mp3: ${UPLOAD_MESSAGES.busy}\n`,
    });
    expect(triesOf(down.requests, a)).toBe(3);
    expect(store.uploads).toEqual([]);
    const up = await serve(store);
    expect((await repo.run(up.url)).stdout).toContain("1 sound uploaded.");
    expect(triesOf(up.requests, b)).toBe(0);
  }, 20_000);

  it("tells a blocked address from notablia, and an unreachable one", async () => {
    const blocked = await serve(memoryStore(), () => ({ status: 403, body: "<html>Blocked" }));
    const { stderr } = await repository({}, FEED).run(blocked.url);
    expect(stderr).toContain("Something else than notablia answered");
    expect(stderr).toContain("(403)");
    const nobody = await repository({}, FEED).run("http://127.0.0.1:1/upload");
    expect(nobody.status).toBe(1);
    expect(nobody.stderr).toContain("notablia can't be reached at 127.0.0.1:1");
  }, 20_000);

  it("never sends a new source twice, since its answer may just have got lost", async () => {
    const { url, requests } = await serve(memoryStore(), (request) =>
      request === "POST /upload" ? { status: 500, body: '{"error":"Failed."}' } : undefined,
    );
    const repo = repository();
    expect((await repo.run(url)).status).toBe(1);
    expect(requests.filter((request) => request === "POST /upload")).toHaveLength(1);
    expect(repo.named()).toBeNull();
  });
});
