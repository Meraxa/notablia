import { useLiveQuery } from "dexie-react-hooks";
import { useCallback, useEffect, useRef } from "react";
import type { VocabContent } from "@/kinds";
import { type DeviceDb, deviceDb } from "./db";
import { readFile } from "./media-files";

// Playing the words' sounds from the device (docs/architecture/vocabulary.md,
// VOC-17), never from an address (MEDIA-12).

/** The sound that plays, and how to stop it. */
let stopCurrent: (() => void) | null = null;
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
    audio.pause();
    URL.revokeObjectURL(url);
    if (stopCurrent === stop) stopCurrent = null;
  };
  stopCurrent = stop;
  audio.addEventListener("ended", stop);
  // Refused by the browser, or stopped before it began: the user selects Play again.
  await audio.play().catch(stop);
}

/**
 * Plays `sound` once when a listening card appears (VOC-18): each time `shown`
 * changes, so the same word plays again when it comes back. After
 * `useWordPlayer`, which stops the sound of the card before.
 */
export function usePlayOnce(sound: string | null, shown: string | number | null): void {
  const played = useRef<typeof shown>(null);
  useEffect(() => {
    if (sound === null || played.current === shown) return;
    played.current = shown;
    void playSound(sound);
  }, [sound, shown]);
}

/** Plays a word's sound; null while the word has none on the device. */
export type WordPlayer = (word: VocabContent) => (() => void) | null;

/**
 * How the words shown are played (VOC-17). Leaving what `shown` stands for,
 * such as a session's card, stops the sound; so does leaving the screen.
 */
export function useWordPlayer(shown: string | number | null): WordPlayer {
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
