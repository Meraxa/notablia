import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VocabContent } from "@/kinds";
import { deviceDb } from "./db";
import { clearAccountData } from "./device-data";
import { deleteFiles, storeFiles } from "./media-files";
import { clipOf, playSound, stopSound, usePlaying, useSoundPlayer } from "./sound";

const A = "a".repeat(64);
const B = "b".repeat(64);

/** The sounds made, in order; jsdom plays nothing itself. */
let sounds: FakeAudio[] = [];
let refuse = false;

class FakeAudio extends EventTarget {
  playing = false;
  readonly src: string;
  constructor(src: string) {
    super();
    this.src = src;
    sounds.push(this);
  }
  async play() {
    if (refuse) throw new DOMException("Not allowed", "NotAllowedError");
    this.playing = true;
  }
  pause() {
    this.playing = false;
  }
}

const revoked = vi.fn();

const word = (sound: string | null): VocabContent => ({
  word: "thorough",
  translation: "gründlich",
  language: "en",
  translationLanguage: "de",
  accept: [],
  example: null,
  exampleTranslation: null,
  note: null,
  image: null,
  sound,
});

beforeEach(async () => {
  await clearAccountData();
  sounds = [];
  refuse = false;
  revoked.mockClear();
  vi.stubGlobal("Audio", FakeAudio);
  let made = 0;
  vi.stubGlobal(
    "URL",
    Object.assign(URL, {
      createObjectURL: (blob: Blob) => `blob:${++made}:${blob.type}`,
      revokeObjectURL: revoked,
    }),
  );
  await storeFiles([
    { sha256: A, type: "audio/mpeg", bytes: new ArrayBuffer(1) },
    { sha256: B, type: "audio/webm", bytes: new ArrayBuffer(1) },
  ]);
  await deviceDb().media.bulkPut([{ sha256: A }, { sha256: B }]);
});

afterEach(() => {
  stopSound();
  vi.unstubAllGlobals();
});

const playing = () => sounds.filter((sound) => sound.playing).map((sound) => sound.src);

describe("VOC-17, MEDIA-12: playing a word's sound", () => {
  it("plays the file on the device, and a new sound stops the one that plays", async () => {
    await playSound(A);
    expect(playing()).toEqual(["blob:1:audio/mpeg"]);
    await playSound(B);
    expect(playing()).toEqual(["blob:2:audio/webm"]);
    expect(revoked).toHaveBeenCalledWith("blob:1:audio/mpeg");
  });

  it("plays only the last of two sounds selected at once", async () => {
    await Promise.all([playSound(A), playSound(B)]);
    expect(playing()).toEqual(["blob:1:audio/webm"]);
  });

  it("frees a sound that ended, and one the browser refuses", async () => {
    await playSound(A);
    sounds[0]?.dispatchEvent(new Event("ended"));
    expect(revoked).toHaveBeenCalledTimes(1);
    refuse = true;
    await playSound(B);
    expect(playing()).toEqual([]);
    expect(revoked).toHaveBeenCalledTimes(2);
  });

  it("offers Play once the sound is on the device, and never without one", async () => {
    await deviceDb().media.delete(A);
    const { result } = renderHook(() => useSoundPlayer(0));
    await waitFor(() => expect(result.current(word(B))).not.toBeNull());
    expect(result.current(word(null))).toBeNull();
    expect(result.current(word(A))).toBeNull();
    await act(() => deviceDb().media.put({ sha256: A }));
    await waitFor(() => expect(result.current(word(A))).not.toBeNull());
  });

  it("no longer offers Play for a file the browser lost", async () => {
    const { result } = renderHook(() => useSoundPlayer(0));
    await waitFor(() => expect(result.current(word(A))).not.toBeNull());
    await deleteFiles([A]);
    await act(() => playSound(A));
    expect(sounds).toEqual([]);
    await waitFor(() => expect(result.current(word(A))).toBeNull());
    expect(result.current(word(B))).not.toBeNull();
  });

  it("stops with the card and with the screen, not when the card is turned over", async () => {
    const { rerender, unmount } = renderHook(({ step }) => useSoundPlayer(step), {
      initialProps: { step: 0 },
    });
    await playSound(A);
    rerender({ step: 0 });
    expect(playing()).toHaveLength(1);
    rerender({ step: 1 });
    expect(playing()).toEqual([]);
    await playSound(B);
    unmount();
    expect(playing()).toEqual([]);
  });
});

/** The clips A and B, and none, as a card has them. */
function useClips() {
  const [play, playing] = [useSoundPlayer(0), usePlaying()];
  return {
    a: clipOf(A, play, playing),
    b: clipOf(B, play, playing),
    none: clipOf(null, play, playing),
  };
}

describe("QUO-9 to QUO-11: a quote's clip", () => {
  it("plays until it is stopped, it ends or another one starts", async () => {
    const { result } = renderHook(useClips);
    await waitFor(() => expect(result.current.a).not.toBeNull());
    expect(result.current.none).toBeNull();
    expect(result.current.a?.playing).toBe(false);

    act(() => result.current.a?.onPlay());
    await waitFor(() => expect(result.current.a?.playing).toBe(true));
    act(() => result.current.a?.onStop());
    expect(result.current.a?.playing).toBe(false);
    expect(playing()).toEqual([]);

    act(() => result.current.a?.onPlay());
    await waitFor(() => expect(result.current.a?.playing).toBe(true));
    act(() => result.current.b?.onPlay());
    await waitFor(() => expect(result.current.b?.playing).toBe(true));
    expect(result.current.a?.playing).toBe(false);
    act(() => void sounds.at(-1)?.dispatchEvent(new Event("ended")));
    expect(result.current.b?.playing).toBe(false);

    // A key of the keyboard pauses it.
    act(() => result.current.a?.onPlay());
    await waitFor(() => expect(result.current.a?.playing).toBe(true));
    act(() => void sounds.at(-1)?.dispatchEvent(new Event("pause")));
    expect(result.current.a?.playing).toBe(false);
  });

  it("has no button while its file isn't on the device", async () => {
    await deviceDb().media.delete(A);
    const { result } = renderHook(useClips);
    await waitFor(() => expect(result.current.b).not.toBeNull());
    expect(result.current.a).toBeNull();
  });
});
