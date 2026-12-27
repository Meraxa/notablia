import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { expect, type Page } from "@playwright/test";

// What a private repository does: it uploads a feed with its files.

export const sha256 = (file: Uint8Array) => createHash("sha256").update(file).digest("hex");

/** Uploads a feed with its files as upload.mjs does (UP-1 to UP-3), and returns the source's ID. */
export async function uploadSource(
  token: string,
  feed: object,
  files: Uint8Array[],
): Promise<string> {
  const send = async (method: string, path: string, body?: Uint8Array) => {
    const response = await fetch(`http://localhost:3002/upload${path}`, {
      method,
      headers: { authorization: `Bearer ${token}` },
      ...(body ? { body: body as BodyInit } : {}),
    });
    expect(response.ok, `${method} ${path}: ${response.status}`).toBe(true);
    return response;
  };
  for (const file of files) await send("PUT", `/files/${sha256(file)}`, file);
  const stored = await send("POST", "", gzipSync(JSON.stringify(feed)));
  return ((await stored.json()) as { source: string }).source;
}

/** A tone as WebM Opus, which every Chromium plays, for `ms` milliseconds. */
export async function recordTone(page: Page, ms = 500): Promise<Uint8Array> {
  const bytes = await page.evaluate(async (length) => {
    const context = new AudioContext();
    const oscillator = context.createOscillator();
    const output = context.createMediaStreamDestination();
    oscillator.connect(output);
    oscillator.start();
    const recorder = new MediaRecorder(output.stream, { mimeType: "audio/webm;codecs=opus" });
    const parts: Blob[] = [];
    recorder.ondataavailable = ({ data }) => parts.push(data);
    const stopped = new Promise((resolve) => {
      recorder.onstop = resolve;
    });
    recorder.start();
    await new Promise((resolve) => setTimeout(resolve, length));
    recorder.stop();
    await stopped;
    return [...new Uint8Array(await new Blob(parts).arrayBuffer())];
  }, ms);
  return new Uint8Array(bytes);
}
