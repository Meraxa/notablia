import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useSyncExternalStore } from "react";
import { useMobile } from "./connection";
import { deviceDb } from "./db";
import { hasNoRoom, onNoRoom, sourceSounds } from "./media";

/** How many of a source's sounds are on the device (MEDIA-14, MEDIA-15). */
export interface SourceSounds {
  onDevice: number;
  total: number;
  /** The rest is on its way, waits for a connection that isn't mobile, or finds no room. */
  rest: "arriving" | "waiting" | "noRoom";
}

/** A source's sounds, kept current while they arrive; null once all are there, or without any. */
export function useSourceSounds(feedId: string | null): SourceSounds | null {
  const mobile = useMobile();
  const noRoom = useSyncExternalStore(onNoRoom, hasNoRoom);
  const rest = noRoom ? "noRoom" : mobile ? "waiting" : "arriving";
  // Apart from each other: the items don't change while the sounds arrive.
  const sounds = useLiveQuery(() => (feedId ? sourceSounds(feedId) : []), [feedId]);
  const stored = useLiveQuery(() => deviceDb().media.toCollection().primaryKeys(), []);
  return useMemo(() => {
    if (!sounds || !stored) return null;
    const here = new Set(stored);
    const onDevice = sounds.filter((sha256) => here.has(sha256)).length;
    return onDevice < sounds.length ? { onDevice, total: sounds.length, rest } : null;
  }, [sounds, stored, rest]);
}
