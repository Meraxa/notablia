import { learningDay } from "@notablia/scheduler";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { deviceDb } from "./db";
import { type UnsavedReviews, unsavedReviews } from "./device-data";
import { type Problem, problemOf } from "./failures";
import { readSettings, type Settings } from "./settings";
import { deviceTimeZone, readStart, type StartData } from "./start";
import { readStatistics, type StatisticsData } from "./statistics";
import { isLoaded, onSyncActivity, type SyncActivity, syncActivity } from "./sync";

const NONE: UnsavedReviews = { waiting: 0, setAside: 0 };

/** Reviews and feedback not saved to the account, kept current as they are added (ACC-11, DEV-4). */
export function useUnsavedReviews(): UnsavedReviews {
  return useLiveQuery(() => unsavedReviews(), [], NONE);
}

/** The current time, updated every minute, so counts follow cards as they come due. */
function useMinute(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/**
 * The data of Today, Lessons and Library, kept current as sources arrive,
 * settings change and time passes; undefined while it loads. The account's
 * ID seeds the daily draw of quotes (RES-5). While `paused`, such as during a
 * session or the first load, it isn't read again with every change.
 */
export function useStartData(account: string, paused = false): StartData | undefined {
  const now = useMinute();
  const data = useLiveQuery(
    () => (paused ? undefined : readStart(now, account)),
    [now, account, paused],
  );
  // The last data stays on screen until fresh data arrives, so Today doesn't
  // go blank when a session ends.
  const last = useRef<StartData | undefined>(undefined);
  if (data !== undefined) last.current = data;
  return data ?? last.current;
}

/**
 * The data of **Progress**, kept current as events arrive and days pass
 * (STAT-1), but not read again every minute (DEV-18); null before the first
 * rating or feedback (STAT-2), undefined while it loads. It is read once
 * `started`, so it never holds up what stands above it (HOME-16).
 */
export function useStatistics(started: boolean): StatisticsData | null | undefined {
  const day = learningDay(useMinute(), deviceTimeZone());
  return useLiveQuery(() => (started ? readStatistics(new Date()) : undefined), [day, started]);
}

/** What has failed for more than a day, for Today (SYNC-14); `waiting` as in `useUnsavedReviews`. */
export function useProblem(waiting: number, online: boolean): Problem | null {
  const now = useMinute();
  const failures = useLiveQuery(() => deviceDb().failures.toArray(), []);
  return problemOf(failures ?? [], waiting, online, now);
}

/** The settings on this device, kept current as they change (SET-3); undefined while they load. */
export function useSettings(): Settings | undefined {
  return useLiveQuery(() => readSettings(), []);
}

/** Whether a sync is running and whether the last one failed (SYNC-11). */
export function useSyncActivity(): SyncActivity {
  return useSyncExternalStore(onSyncActivity, syncActivity);
}

/** Whether the device has loaded the account's data (SYNC-9); undefined while it reads. */
export function useLoaded(): boolean | undefined {
  return useLiveQuery(() => isLoaded(), []);
}
