// Pictures from the device (docs/architecture/media.md, MEDIA-10, MEDIA-12, MEDIA-16).
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deviceDb } from "./db";
import { clearAccountData } from "./device-data";
import { deleteAllFiles, storeFiles } from "./media-files";
import { openPictures, usePicture } from "./pictures";

const [A, B] = ["a", "b"].map((letter) => letter.repeat(64)) as [string, string];
const revoked = vi.fn();
let made = 0;
/** What the browser says to a picture it is asked to decode. */
const decode = vi.fn(async () => {});

const store = (sha256: string) =>
  storeFiles([{ sha256, type: "image/webp", bytes: new ArrayBuffer(1) }]);

beforeEach(async () => {
  await clearAccountData();
  await deleteAllFiles();
  made = 0;
  vi.clearAllMocks();
  decode.mockResolvedValue(undefined);
  vi.stubGlobal(
    "URL",
    Object.assign(URL, { createObjectURL: () => `blob:${++made}`, revokeObjectURL: revoked }),
  );
  Object.defineProperties(HTMLImageElement.prototype, {
    decode: { value: decode, configurable: true },
    naturalWidth: { get: () => 320, configurable: true },
    naturalHeight: { get: () => 240, configurable: true },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("the pictures of a screen", () => {
  it("are read from the device once, with their size, and freed when the screen goes", async () => {
    await store(A);
    const pictures = openPictures();
    const first = await pictures.load(A);
    expect(first).toEqual({ url: "blob:1", width: 320, height: 240 });
    expect(await pictures.load(A)).toBe(first);
    expect(revoked).not.toHaveBeenCalled();
    pictures.release();
    await waitFor(() => expect(revoked).toHaveBeenCalledWith("blob:1"));
  });

  it("are freed too when the screen goes while one is read", async () => {
    await store(A);
    const pictures = openPictures();
    const reading = pictures.load(A);
    pictures.release();
    await reading;
    await waitFor(() => expect(revoked).toHaveBeenCalledWith("blob:1"));
  });

  it("aren't read any more once the screen has gone, unless React shows it again", async () => {
    await store(A);
    const pictures = openPictures();
    pictures.release();
    expect(await pictures.load(A)).toBeNull();
    expect(made).toBe(0);
    pictures.reopen();
    expect(await pictures.load(A)).not.toBeNull();
  });

  it("are looked for again once they may have arrived", async () => {
    const pictures = openPictures();
    expect(await pictures.load(null)).toBeNull();
    expect(await pictures.load(A)).toBeNull();
    await store(A);
    expect(await pictures.load(A)).not.toBeNull();
  });

  it("leave out a file the browser can't show", async () => {
    await store(A);
    decode.mockRejectedValueOnce(new DOMException("", "EncodingError"));
    expect(await openPictures().load(A)).toBeNull();
    expect(revoked).toHaveBeenCalledWith("blob:1");
  });
});

describe("the picture of an opened item", () => {
  it("shows once it has arrived, and changes with the item", async () => {
    await store(B);
    await deviceDb().media.put({ sha256: B });
    const { result, rerender } = renderHook(({ sha256 }) => usePicture(sha256), {
      initialProps: { sha256: A as string | null },
    });
    // Not on the device, which isn't the same as still being read.
    await waitFor(() => expect(result.current).toBeNull());
    await store(A);
    await act(() => deviceDb().media.put({ sha256: A }));
    await waitFor(() => expect(result.current).toMatchObject({ width: 320 }));
    const before = result.current?.url;
    rerender({ sha256: B });
    expect(result.current).toBeUndefined();
    await waitFor(() => expect(result.current).toMatchObject({ width: 320 }));
    expect(result.current?.url).not.toBe(before);
    expect(revoked).toHaveBeenCalledWith(before);
    rerender({ sha256: null });
    expect(result.current).toBeNull();
  });

  it("is never said to be missing while it is read", async () => {
    await store(A);
    await deviceDb().media.put({ sha256: A });
    const seen: unknown[] = [];
    const { result, rerender } = renderHook(
      ({ sha256 }) => {
        const picture = usePicture(sha256);
        if (sha256) seen.push(picture);
        return picture;
      },
      { initialProps: { sha256: null as string | null } },
    );
    await act(() => deviceDb().media.count());
    rerender({ sha256: A });
    await waitFor(() => expect(result.current).toMatchObject({ width: 320 }));
    expect(seen).not.toContain(null);
  });
});
