import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { type FetchOptions, fetchFeed, type Resolve } from "../src/index.ts";

// Tests serve feeds on 127.0.0.1 under made-up host names. The stubbed
// resolver maps the names, and only the test server's address is allowed,
// so the rest of SRC-3 stays in force. The servers listen on ports of their
// own, so these options allow any port; "only port 443" checks the real rule.
const servers: Server[] = [];

async function serve(handler: RequestListener): Promise<number> {
  const server = createServer(handler);
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return (server.address() as AddressInfo).port;
}

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))),
  );
});

const HOSTS: Record<string, string> = {
  "feed.test": "127.0.0.1",
  "internal.test": "10.0.0.5",
  "metadata.test": "169.254.169.254",
  "mixed.test": "127.0.0.1",
  localhost: "127.0.0.1",
};

const resolve: Resolve = async (hostname) => {
  if (hostname === "mixed.test") {
    return [
      { address: "127.0.0.1", family: 4 },
      { address: "10.0.0.5", family: 4 },
    ];
  }
  const address = HOSTS[hostname];
  if (!address) throw Object.assign(new Error("not found"), { code: "ENOTFOUND" });
  return [{ address, family: 4 }];
};

const onlyTestServer = (address: string) => address === "127.0.0.1";

const options: FetchOptions = {
  resolve,
  isAllowedAddress: onlyTestServer,
  isAllowedPort: () => true,
};

const feedUrl = (port: number, path = "/learn.json", host = "feed.test") =>
  new URL(`http://${host}:${port}${path}`);

describe("fetching a feed", () => {
  it("returns the body and the final URL", async () => {
    const port = await serve((_req, res) => res.end('{"format":1}'));
    const result = await fetchFeed(feedUrl(port), options);
    expect(result).toEqual({
      ok: true,
      body: '{"format":1}',
      url: feedUrl(port),
      validators: { etag: null, lastModified: null },
    });
  });

  it("asks for JSON and names itself", async () => {
    let headers: Record<string, unknown> = {};
    const port = await serve((req, res) => {
      headers = req.headers;
      res.end("{}");
    });
    await fetchFeed(feedUrl(port), options);
    expect(headers.accept).toBe("application/json");
    expect(String(headers["user-agent"])).toMatch(/^notablia-sources\//);
  });

  it("decompresses a gzipped body", async () => {
    const port = await serve((_req, res) => {
      res.setHeader("content-encoding", "gzip");
      res.end(gzipSync('{"format":1}'));
    });
    const result = await fetchFeed(feedUrl(port), options);
    expect(result.ok && !result.notModified && result.body).toBe('{"format":1}');
  });

  it("SRC-13: reports an HTTP error with its status", async () => {
    const port = await serve((_req, res) => {
      res.statusCode = 404;
      res.end("nope");
    });
    expect(await fetchFeed(feedUrl(port), options)).toEqual({
      ok: false,
      kind: "not-reachable",
      reason: "The server answered 404 Not Found.",
    });
  });

  it("SRC-13: names the status in notablia's words, not the server's", async () => {
    const port = await serve((_req, res) => {
      res.statusCode = 404;
      res.statusMessage = "Your account is locked, sign in at evil.example";
      res.end();
    });
    expect(await fetchFeed(feedUrl(port), options)).toEqual({
      ok: false,
      kind: "not-reachable",
      reason: "The server answered 404 Not Found.",
    });
    const unknown = await serve((_req, res) => {
      res.statusCode = 599;
      res.statusMessage = "Call +1 555 0100";
      res.end();
    });
    expect(await fetchFeed(feedUrl(unknown), options)).toEqual({
      ok: false,
      kind: "not-reachable",
      reason: "The server answered 599.",
    });
  });

  it("SRC-13: reports a host that can't be found", async () => {
    expect(await fetchFeed(new URL("https://unknown.test/learn.json"), options)).toEqual({
      ok: false,
      kind: "not-reachable",
      reason: "The server can't be found.",
    });
  });

  it("SRC-13: reports a refused connection", async () => {
    const port = await serve(() => {});
    await new Promise((done) => servers.pop()?.close(done));
    const result = await fetchFeed(feedUrl(port), options);
    expect(result).toEqual({
      ok: false,
      kind: "not-reachable",
      reason: "The server refused the connection.",
    });
  });
});

describe("SRC-3: only public addresses", () => {
  it("refuses a host that resolves to a private or metadata address", async () => {
    for (const host of ["internal.test", "metadata.test"]) {
      expect(await fetchFeed(new URL(`https://${host}/learn.json`), options), host).toEqual({
        ok: false,
        kind: "not-reachable",
        reason: "The address isn't public.",
      });
    }
  });

  it("refuses a host with any address that isn't public", async () => {
    const port = await serve((_req, res) => res.end("{}"));
    const result = await fetchFeed(feedUrl(port, "/learn.json", "mixed.test"), options);
    expect(result.ok).toBe(false);
  });

  it("refuses an IP address in the URL without looking it up", async () => {
    for (const url of ["https://169.254.169.254/latest", "https://[::1]/learn.json"]) {
      expect(await fetchFeed(new URL(url), options), url).toEqual({
        ok: false,
        kind: "not-reachable",
        reason: "The address isn't public.",
      });
    }
  });

  it("uses the real rules without a stub", async () => {
    const port = await serve((_req, res) => res.end("{}"));
    const result = await fetchFeed(new URL(`http://127.0.0.1:${port}/learn.json`));
    expect(result).toEqual({
      ok: false,
      kind: "not-reachable",
      reason: "The address isn't public.",
    });
  });

  it("checks every redirect again", async () => {
    const port = await serve((_req, res) => {
      res.statusCode = 302;
      res.setHeader("location", "https://metadata.test/latest/meta-data/");
      res.end();
    });
    expect(await fetchFeed(feedUrl(port), options)).toEqual({
      ok: false,
      kind: "not-reachable",
      reason: "The address isn't public.",
    });
  });

  it("follows at most 3 redirects", async () => {
    let hits = 0;
    const port = await serve((req, res) => {
      hits++;
      const step = Number(req.url?.slice(1)) || 0;
      if (step < 10) {
        res.statusCode = 301;
        res.setHeader("location", `/${step + 1}`);
        res.end();
      } else res.end("{}");
    });
    const local = { ...options, policy: { allowLocalFeeds: true } };
    const three = await serve((req, res) => {
      const step = Number(req.url?.slice(1)) || 0;
      if (step < 3) {
        res.statusCode = 302;
        res.setHeader("location", `/${step + 1}`);
        res.end();
      } else res.end('{"followed":3}');
    });
    const followed = await fetchFeed(new URL(`http://localhost:${three}/0`), local);
    expect(followed.ok && !followed.notModified && followed.body).toBe('{"followed":3}');

    expect(await fetchFeed(new URL(`http://localhost:${port}/0`), local)).toEqual({
      ok: false,
      kind: "not-reachable",
      reason: "The address redirects too often.",
    });
    expect(hits).toBe(4);
  });

  it("refuses a redirect to an invalid address", async () => {
    const port = await serve((_req, res) => {
      res.statusCode = 302;
      res.setHeader("location", "https://[");
      res.end();
    });
    expect(await fetchFeed(feedUrl(port), options)).toEqual({
      ok: false,
      kind: "not-reachable",
      reason: "The address redirects to an invalid address.",
    });
  });

  it("refuses a redirect away from https", async () => {
    const port = await serve((_req, res) => {
      res.statusCode = 302;
      res.setHeader("location", "http://example.com/learn.json");
      res.end();
    });
    expect(await fetchFeed(feedUrl(port), options)).toEqual({
      ok: false,
      kind: "not-reachable",
      reason: "The address redirects to one that isn't https.",
    });
  });
});

describe("SRC-3: only port 443", () => {
  const strictPorts: FetchOptions = { resolve, isAllowedAddress: onlyTestServer };
  const OTHER_PORT = {
    ok: false,
    kind: "not-reachable",
    reason: "The address uses a port other than 443, the standard port for https.",
  };

  it("refuses another port without connecting", async () => {
    let hits = 0;
    const port = await serve((_req, res) => {
      hits++;
      res.end("{}");
    });
    expect(await fetchFeed(new URL(`https://feed.test:${port}/learn.json`), strictPorts)).toEqual(
      OTHER_PORT,
    );
    expect(hits).toBe(0);
  });

  it("refuses a redirect to another port", async () => {
    const port = await serve((_req, res) => {
      res.statusCode = 302;
      res.setHeader("location", "https://feed.test:8443/learn.json");
      res.end();
    });
    expect(
      await fetchFeed(feedUrl(port), { ...strictPorts, isAllowedPort: (p) => p === port }),
    ).toEqual(OTHER_PORT);
  });

  it("lets the local server fetch its own feeds on any port", async () => {
    const port = await serve((_req, res) => res.end("{}"));
    const local = { ...strictPorts, policy: { allowLocalFeeds: true } };
    const result = await fetchFeed(new URL(`http://localhost:${port}/learn.json`), local);
    expect(result.ok).toBe(true);
  });
});

describe("SRC-4: limits", () => {
  it("gives up when the server doesn't answer in time", async () => {
    const port = await serve(() => {
      // Never answers.
    });
    const result = await fetchFeed(feedUrl(port), { ...options, timeoutMs: 200 });
    expect(result).toEqual({
      ok: false,
      kind: "not-reachable",
      reason: "The server didn't answer within 10 seconds.",
    });
  });

  it("gives up on a body that stops arriving, compressed or not", async () => {
    const compressed = gzipSync(JSON.stringify({ format: 1, items: "x".repeat(100_000) }));
    for (const gzip of [false, true]) {
      const port = await serve((_req, res) => {
        if (gzip) res.setHeader("content-encoding", "gzip");
        // Part of the body, then nothing: the connection stays open.
        res.write(gzip ? compressed.subarray(0, 100) : '{"format":1,');
      });
      const result = await fetchFeed(feedUrl(port), { ...options, timeoutMs: 300 });
      expect(result, gzip ? "gzip" : "plain").toEqual({
        ok: false,
        kind: "not-reachable",
        reason: "The server didn't answer within 10 seconds.",
      });
    }
  });

  it("refuses a body over the limit, declared or streamed", async () => {
    const declared = await serve((_req, res) => {
      res.setHeader("content-length", "2000");
      res.end("x".repeat(2000));
    });
    expect(await fetchFeed(feedUrl(declared), { ...options, maxBytes: 1000 })).toEqual({
      ok: false,
      kind: "too-big",
    });
    const streamed = await serve((_req, res) => {
      res.write("x".repeat(800));
      res.end("x".repeat(800));
    });
    expect(await fetchFeed(feedUrl(streamed), { ...options, maxBytes: 1000 })).toEqual({
      ok: false,
      kind: "too-big",
    });
  });

  it("counts the decompressed size", async () => {
    const port = await serve((_req, res) => {
      res.setHeader("content-encoding", "gzip");
      res.end(gzipSync("x".repeat(100_000)));
    });
    expect(await fetchFeed(feedUrl(port), { ...options, maxBytes: 10_000 })).toEqual({
      ok: false,
      kind: "too-big",
    });
  });
});

describe("UPD-3: fetching conditionally", () => {
  const LAST_MODIFIED = "Sat, 12 Dec 2026 07:00:00 GMT";

  /** A server that answers 304 when the request carries its validators. */
  async function conditionalServer(seen: Array<Record<string, unknown>>) {
    return serve((req, res) => {
      seen.push(req.headers);
      if (
        req.headers["if-none-match"] === '"v1"' ||
        req.headers["if-modified-since"] === LAST_MODIFIED
      ) {
        res.statusCode = 304;
        res.end();
        return;
      }
      res.setHeader("etag", '"v1"');
      res.setHeader("last-modified", LAST_MODIFIED);
      res.end("{}");
    });
  }

  it("returns the feed's validators", async () => {
    const port = await conditionalServer([]);
    const result = await fetchFeed(feedUrl(port), options);
    expect(result).toMatchObject({
      ok: true,
      validators: { etag: '"v1"', lastModified: LAST_MODIFIED },
    });
  });

  it("sends the validators back and reads a 304 as not modified", async () => {
    const seen: Array<Record<string, unknown>> = [];
    const port = await conditionalServer(seen);
    const result = await fetchFeed(feedUrl(port), {
      ...options,
      validators: { etag: '"v1"', lastModified: LAST_MODIFIED },
    });
    expect(result).toEqual({ ok: true, notModified: true });
    expect(seen[0]).toMatchObject({ "if-none-match": '"v1"', "if-modified-since": LAST_MODIFIED });
  });

  it("sends only the validators it has", async () => {
    const seen: Array<Record<string, unknown>> = [];
    const port = await conditionalServer(seen);
    const result = await fetchFeed(feedUrl(port), {
      ...options,
      validators: { etag: null, lastModified: LAST_MODIFIED },
    });
    expect(result).toEqual({ ok: true, notModified: true });
    expect(seen[0]?.["if-none-match"]).toBeUndefined();
  });

  it("returns the new feed when the validators no longer match", async () => {
    const port = await conditionalServer([]);
    const result = await fetchFeed(feedUrl(port), {
      ...options,
      validators: { etag: '"v0"', lastModified: null },
    });
    expect(result).toMatchObject({ ok: true, body: "{}" });
  });

  it("sends the validators again after a redirect", async () => {
    const seen: Array<Record<string, unknown>> = [];
    const target = await conditionalServer(seen);
    const port = await serve((_req, res) => {
      res.statusCode = 301;
      res.setHeader("location", feedUrl(target, "/learn.json", "localhost").href);
      res.end();
    });
    // Redirects on the test server stay on http, which only local feeds allow.
    const result = await fetchFeed(feedUrl(port, "/learn.json", "localhost"), {
      ...options,
      policy: { allowLocalFeeds: true },
      validators: { etag: '"v1"', lastModified: null },
    });
    expect(result).toEqual({ ok: true, notModified: true });
    expect(seen).toHaveLength(1);
  });

  it("reads a 304 to an unconditional request as an error", async () => {
    const port = await serve((_req, res) => {
      res.statusCode = 304;
      res.end();
    });
    const result = await fetchFeed(feedUrl(port), options);
    expect(result).toEqual({
      ok: false,
      kind: "not-reachable",
      reason: "The server answered 304 Not Modified.",
    });
  });
});
