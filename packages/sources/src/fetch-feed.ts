// Fetches a feed: public addresses on port 443 only, every redirect checked
// again, at most 3 redirects, 10 seconds and 5 MB (SRC-3, SRC-4), and
// conditionally for an update check (UPD-3).
// docs/architecture/sources.md, "Who and what can be fetched"
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http, { STATUS_CODES } from "node:http";
import https from "node:https";
import { isIP, type LookupFunction } from "node:net";
import { pipeline, type Readable } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import { isPublicAddress } from "./address.ts";
import { type FetchPolicy, isLocalHost, parseFeedUrl, STRICT } from "./url.ts";

export const MAX_REDIRECTS = 3;
export const TIMEOUT_MS = 10_000;
export const MAX_BYTES = 5 * 1024 * 1024;
/** The port a feed may be fetched from (SRC-3): the standard one for https. */
export const FEED_PORT = 443;

/** The validators of a feed's last fetch, sent back by an update check (UPD-3). */
export interface Validators {
  etag: string | null;
  lastModified: string | null;
}

export type FetchResult =
  /** The feed, where redirects led, and its validators for the next check. */
  | { ok: true; notModified?: false; body: string; url: URL; validators: Validators }
  /** UPD-3: the feed hasn't changed since the validators that were sent. */
  | { ok: true; notModified: true }
  /** SRC-13: the reason is a sentence for the user. */
  | { ok: false; kind: "not-reachable"; reason: string }
  /** SRC-17 */
  | { ok: false; kind: "too-big" };

/** Resolves a host name to its addresses; stubbed in tests. */
export type Resolve = (hostname: string) => Promise<LookupAddress[]>;

export interface FetchOptions {
  policy?: FetchPolicy;
  resolve?: Resolve;
  /** Which addresses may be connected to; the default is SRC-3. */
  isAllowedAddress?: (address: string) => boolean;
  /** Which ports may be connected to; the default is SRC-3's port 443. */
  isAllowedPort?: (port: number) => boolean;
  timeoutMs?: number;
  maxBytes?: number;
  /** Fetches conditionally with these validators (UPD-3). */
  validators?: Validators;
}

const systemResolve: Resolve = (hostname) =>
  new Promise((resolve, reject) => {
    dnsLookup(hostname, { all: true, verbatim: true }, (error, addresses) =>
      error ? reject(error) : resolve(addresses),
    );
  });

class NotPublicError extends Error {}
class TooBigError extends Error {}

/** A `lookup` for the connection that refuses a host with any address that isn't allowed. */
function checkedLookup(resolve: Resolve, allowed: (address: string) => boolean): LookupFunction {
  return (hostname, options, callback) => {
    resolve(hostname).then(
      (addresses) => {
        if (addresses.length === 0 || addresses.some(({ address }) => !allowed(address))) {
          callback(new NotPublicError(), "", 0);
        } else if (options.all) {
          (callback as unknown as (error: null, addresses: LookupAddress[]) => void)(
            null,
            addresses,
          );
        } else {
          const [first] = addresses as [LookupAddress];
          callback(null, first.address, first.family);
        }
      },
      (error: NodeJS.ErrnoException) => callback(error, "", 0),
    );
  };
}

function decoder(encoding: string | undefined) {
  switch (encoding?.toLowerCase()) {
    case "gzip":
    case "x-gzip":
      return createGunzip();
    case "deflate":
      return createInflate();
    case "br":
      return createBrotliDecompress();
    default:
      return;
  }
}

/**
 * The body, decompressed. `pipeline`, not `pipe`: when the timeout or the size
 * limit destroys the response, the decompressed stream ends with an error too,
 * instead of waiting forever for the rest of a body that never comes (SRC-4).
 */
function decoded(response: http.IncomingMessage): Readable {
  const decompress = decoder(response.headers["content-encoding"]);
  if (!decompress) return response;
  return pipeline(response, decompress, () => {
    // Errors reach the reader through the decompressed stream.
  });
}

async function readBody(response: http.IncomingMessage, maxBytes: number): Promise<string> {
  const declared = Number(response.headers["content-length"]);
  if (Number.isFinite(declared) && declared > maxBytes) throw new TooBigError();
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of decoded(response)) {
    size += (chunk as Buffer).length;
    if (size > maxBytes) {
      response.destroy();
      throw new TooBigError();
    }
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

interface Answer {
  response: http.IncomingMessage;
}

function request(
  url: URL,
  lookup: LookupFunction,
  signal: AbortSignal,
  validators: Validators | undefined,
): Promise<Answer> {
  const client = url.protocol === "https:" ? https : http;
  const conditional: Record<string, string> = {};
  if (validators?.etag) conditional["if-none-match"] = validators.etag;
  if (validators?.lastModified) conditional["if-modified-since"] = validators.lastModified;
  return new Promise((resolve, reject) => {
    const req = client.get(
      url,
      {
        lookup,
        signal,
        headers: {
          accept: "application/json",
          "accept-encoding": "gzip, deflate, br",
          "user-agent": "notablia-sources/1 (+https://docs.notablia.dev/)",
          ...conditional,
        },
      },
      (response) => resolve({ response }),
    );
    req.on("error", reject);
  });
}

const NOT_PUBLIC = "The address isn't public.";
const TIMED_OUT = `The server didn't answer within ${TIMEOUT_MS / 1000} seconds.`;

/** The port a URL connects to. */
function portOf(url: URL): number {
  if (url.port) return Number(url.port);
  return url.protocol === "https:" ? 443 : 80;
}

/**
 * The sentence SRC-13 shows for a failed connection. A timeout comes first:
 * one that strikes while the body arrives surfaces as a reset connection.
 */
function reasonFor(error: unknown, signal: AbortSignal): string {
  if (signal.aborted) return TIMED_OUT;
  if (error instanceof NotPublicError) return NOT_PUBLIC;
  const code = (error as NodeJS.ErrnoException)?.code ?? "";
  if ((error as Error)?.name === "AbortError" || code === "ABORT_ERR") return TIMED_OUT;
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "The server can't be found.";
  if (code === "ECONNREFUSED") return "The server refused the connection.";
  if (code === "ECONNRESET") return "The server closed the connection.";
  if (
    code.startsWith("ERR_TLS") ||
    code.includes("CERT") ||
    code === "DEPTH_ZERO_SELF_SIGNED_CERT"
  ) {
    return "The server's certificate isn't valid.";
  }
  return "The connection failed.";
}

/** Fetches the feed at `start`, which the caller has checked with `parseFeedUrl`. */
export async function fetchFeed(start: URL, options: FetchOptions = {}): Promise<FetchResult> {
  const policy = options.policy ?? STRICT;
  const resolve = options.resolve ?? systemResolve;
  const maxBytes = options.maxBytes ?? MAX_BYTES;
  const signal = AbortSignal.timeout(options.timeoutMs ?? TIMEOUT_MS);
  const isAllowedPort = options.isAllowedPort ?? ((port: number) => port === FEED_PORT);
  const isLocal = (url: URL) => policy.allowLocalFeeds && isLocalHost(url);
  const allowedFor = (url: URL) => (address: string) =>
    isLocal(url) || (options.isAllowedAddress ?? isPublicAddress)(address);

  let url = start;
  for (let redirects = 0; ; redirects++) {
    const allowed = allowedFor(url);
    // An IP address in the URL is connected to without a lookup.
    const literal = url.hostname.replace(/^\[|\]$/g, "");
    if (isIP(literal) && !allowed(literal)) {
      return { ok: false, kind: "not-reachable", reason: NOT_PUBLIC };
    }
    if (!isLocal(url) && !isAllowedPort(portOf(url))) {
      return {
        ok: false,
        kind: "not-reachable",
        reason: `The address uses a port other than ${FEED_PORT}, the standard port for https.`,
      };
    }
    let answer: Answer;
    try {
      answer = await request(url, checkedLookup(resolve, allowed), signal, options.validators);
    } catch (error) {
      return { ok: false, kind: "not-reachable", reason: reasonFor(error, signal) };
    }
    const { response } = answer;
    const status = response.statusCode ?? 0;
    const location = response.headers.location;

    // A 304 answers only a conditional request; to any other it is an error.
    if (status === 304 && (options.validators?.etag || options.validators?.lastModified)) {
      response.resume();
      return { ok: true, notModified: true };
    }

    if (status >= 300 && status < 400 && location) {
      response.resume();
      if (redirects >= MAX_REDIRECTS) {
        return { ok: false, kind: "not-reachable", reason: "The address redirects too often." };
      }
      let target: URL;
      try {
        target = new URL(location, url);
      } catch {
        return {
          ok: false,
          kind: "not-reachable",
          reason: "The address redirects to an invalid address.",
        };
      }
      const next = parseFeedUrl(target.href, policy);
      if (!next) {
        return {
          ok: false,
          kind: "not-reachable",
          reason: "The address redirects to one that isn't https.",
        };
      }
      url = next;
      continue;
    }
    if (status < 200 || status >= 300) {
      response.resume();
      // The status in notablia's words: the server's own text isn't shown (SRC-13).
      const text = STATUS_CODES[status] ?? "";
      return {
        ok: false,
        kind: "not-reachable",
        reason: `The server answered ${status}${text ? ` ${text}` : ""}.`,
      };
    }
    try {
      const body = await readBody(response, maxBytes);
      const header = (name: string) => {
        const value = response.headers[name];
        return typeof value === "string" && value !== "" ? value : null;
      };
      return {
        ok: true,
        body,
        url,
        validators: { etag: header("etag"), lastModified: header("last-modified") },
      };
    } catch (error) {
      if (error instanceof TooBigError) return { ok: false, kind: "too-big" };
      return { ok: false, kind: "not-reachable", reason: reasonFor(error, signal) };
    }
  }
}
