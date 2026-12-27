import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { type DeviceDb, deviceDb } from "./db";
import { readFile } from "./media-files";

// Playing the words' sounds from the device (docs/architecture/vocabulary.md,
// VOC-17), never from an address (MEDIA-12).

/** The sound that plays, and how to stop it. */
let stopCurrent: (() => void) | null = null;
/** The hash of the sound that plays, for the button that then stops it (QUO-10). */
let playing: string | null = null;
const listeners = new Set<() => void>();
function setPlaying(sha256: string | null) {
  playing = sha256;
  for (const listener of listeners) listener();
}
function onPlaying(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The hash of the sound that plays now, or null. */
export function usePlaying(): string | null {
  return useSyncExternalStore(onPlaying, () => playing);
}

/** Counts the requests, so a sound read slowly doesn't start after a later one. */
let latest = 0;

/** Stops the sound that plays, if any, and one that is about to. */
export function stopSound(): void {
  latest++;
  stopCurrent?.();
}

/** Plays a sound from the device in place of the one that plays (VOC-17). */
export async function playSound(sha256: string, db: DeviceDb = deviceDb()): Promise<void> {
  stopSound();
  const request = latest;
  const sound = await readFile(sha256);
  if (!sound) {
    // The browser lost the file: Play goes away until the next download brings it back.
    await db.media.delete(sha256);
    return;
  }
  if (request !== latest) return;
  const url = URL.createObjectURL(sound);
  const audio = new Audio(url);
  const stop = () => {
    audio.removeEventListener("pause", stop);
    audio.pause();
    URL.revokeObjectURL(url);
    if (stopCurrent !== stop) return;
    stopCurrent = null;
    setPlaying(null);
  };
  stopCurrent = stop;
  setPlaying(sha256);
  audio.addEventListener("ended", stop);
  // Such as a key of the keyboard, headphones pulled out, or a broken file (QUO-10).
  audio.addEventListener("pause", stop);
  audio.addEventListener("error", stop);
  // Refused by the browser, or stopped before it began: the user selects Play again.
  await audio.play().catch(stop);
}

/**
 * Plays `sound` once when a listening card appears (VOC-18): each time `shown`
 * changes, so the same word plays again when it comes back. After
 * `useSoundPlayer`, which stops the sound of the card before.
 */
export function usePlayOnce(sound: string | null, shown: string | number | null): void {
  const played = useRef<typeof shown>(null);
  useEffect(() => {
    if (sound === null || played.current === shown) return;
    played.current = shown;
    void playSound(sound);
  }, [sound, shown]);
}

/** Plays the sound of a word or a quote; null while it has none on the device. */
export type SoundPlayer = (item: { sound: string | null }) => (() => void) | null;

/**
 * How the words shown are played (VOC-17). Leaving what `shown` stands for,
 * such as a session's card, stops the sound; so does leaving the screen.
 */
export function useSoundPlayer(shown: string | number | null): SoundPlayer {
  const stored = useLiveQuery(
    async () => new Set(await deviceDb().media.toCollection().primaryKeys()),
    [],
  );
  const before = useRef(shown);
  useEffect(() => {
    if (before.current !== shown) stopSound();
    before.current = shown;
  }, [shown]);
  useEffect(() => stopSound, []);
  return useCallback(
    ({ sound }) => (sound && stored?.has(sound) ? () => void playSound(sound) : null),
    [stored],
  );
}

/** A quote's clip on the device, and how to play and stop it (QUO-9, QUO-10). */
export interface Clip {
  playing: boolean;
  onPlay: () => void;
  onStop: () => void;
}

/** A quote's clip with its button (QUO-9), or null while it isn't on the device (QUO-11). */
export function clipOf(
  sound: string | null,
  play: SoundPlayer,
  playing: string | null,
): Clip | null {
  const onPlay = play({ sound });
  return onPlay && { playing: playing === sound, onPlay, onStop: stopSound };
}
