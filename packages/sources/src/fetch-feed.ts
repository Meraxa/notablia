// Fetches a feed: public addresses only, every redirect checked again, at
// most 3 redirects, 10 seconds and 5 MB (SRC-3, SRC-4).
// docs/architecture/sources.md, "Who and what can be fetched"
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http, { STATUS_CODES } from "node:http";
import https from "node:https";
import { isIP, type LookupFunction } from "node:net";
import type { Readable } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";
import { isPublicAddress } from "./address.ts";
import { type FetchPolicy, isLocalHost, parseFeedUrl, STRICT } from "./url.ts";

export const MAX_REDIRECTS = 3;
export const TIMEOUT_MS = 10_000;
export const MAX_BYTES = 5 * 1024 * 1024;

export type FetchResult =
  | { ok: true; body: string; url: URL }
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
  timeoutMs?: number;
  maxBytes?: number;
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

function decoded(response: http.IncomingMessage): Readable {
  switch (response.headers["content-encoding"]?.toLowerCase()) {
    case "gzip":
    case "x-gzip":
      return response.pipe(createGunzip());
    case "deflate":
      return response.pipe(createInflate());
    case "br":
      return response.pipe(createBrotliDecompress());
    default:
      return response;
  }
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

function request(url: URL, lookup: LookupFunction, signal: AbortSignal): Promise<Answer> {
  const client = url.protocol === "https:" ? https : http;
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
        },
      },
      (response) => resolve({ response }),
    );
    req.on("error", reject);
  });
}

/** The sentence SRC-13 shows for a failed connection. */
function reasonFor(error: unknown): string {
  if (error instanceof NotPublicError) return "The address isn't public.";
  const code = (error as NodeJS.ErrnoException)?.code ?? "";
  if ((error as Error)?.name === "AbortError" || code === "ABORT_ERR") {
    return `The server didn't answer within ${TIMEOUT_MS / 1000} seconds.`;
  }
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
  const allowedFor = (url: URL) => (address: string) =>
    (policy.allowLocalFeeds && isLocalHost(url)) ||
    (options.isAllowedAddress ?? isPublicAddress)(address);

  let url = start;
  for (let redirects = 0; ; redirects++) {
    const allowed = allowedFor(url);
    // An IP address in the URL is connected to without a lookup.
    const literal = url.hostname.replace(/^\[|\]$/g, "");
    if (isIP(literal) && !allowed(literal)) {
      return { ok: false, kind: "not-reachable", reason: "The address isn't public." };
    }
    let answer: Answer;
    try {
      answer = await request(url, checkedLookup(resolve, allowed), signal);
    } catch (error) {
      return { ok: false, kind: "not-reachable", reason: reasonFor(error) };
    }
    const { response } = answer;
    const status = response.statusCode ?? 0;
    const location = response.headers.location;

    if (status >= 300 && status < 400 && location) {
      response.resume();
      if (redirects >= MAX_REDIRECTS) {
        return { ok: false, kind: "not-reachable", reason: "The address redirects too often." };
      }
      const next = parseFeedUrl(new URL(location, url).href, policy);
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
      const text = response.statusMessage || STATUS_CODES[status] || "";
      return {
        ok: false,
        kind: "not-reachable",
        reason: `The server answered ${status}${text ? ` ${text}` : ""}.`,
      };
    }
    try {
      return { ok: true, body: await readBody(response, maxBytes), url };
    } catch (error) {
      if (error instanceof TooBigError) return { ok: false, kind: "too-big" };
      return { ok: false, kind: "not-reachable", reason: reasonFor(error) };
    }
  }
}
