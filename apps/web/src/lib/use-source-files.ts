import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useSyncExternalStore } from "react";
import { useMobile } from "./connection";
import { deviceDb } from "./db";
import { hasNoRoom, onNoRoom, sourceFiles } from "./media";

/** How many of a source's files are on the device (MEDIA-14, MEDIA-15). */
export interface SourceFiles {
  onDevice: number;
  total: number;
  /** What the source has. */
  what: "sounds" | "pictures" | "both";
  /** The rest is on its way, waits for a connection that isn't mobile, or finds no room. */
  rest: "arriving" | "waiting" | "noRoom";
}

/** A source's files, kept current while they arrive; null once all are there, or without any. */
export function useSourceFiles(feedId: string | null): SourceFiles | null {
  const mobile = useMobile();
  const noRoom = useSyncExternalStore(onNoRoom, hasNoRoom);
  const rest = noRoom ? "noRoom" : mobile ? "waiting" : "arriving";
  // Apart from each other: the items don't change while the files arrive.
  const files = useLiveQuery(() => (feedId ? sourceFiles(feedId) : null), [feedId]);
  const stored = useLiveQuery(() => deviceDb().media.toCollection().primaryKeys(), []);
  return useMemo(() => {
    if (!files || !stored) return null;
    const { sounds, pictures } = files;
    const here = new Set(stored);
    const all = [...sounds, ...pictures];
    const onDevice = all.filter((sha256) => here.has(sha256)).length;
    if (onDevice === all.length) return null;
    const what = pictures.length === 0 ? "sounds" : sounds.length === 0 ? "pictures" : "both";
    return { onDevice, total: all.length, what, rest };
  }, [files, stored, rest]);
}
