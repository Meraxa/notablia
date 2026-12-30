import { learningDay } from "@notablia/scheduler";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { deviceDb } from "./db";
import { type UnsavedReviews, unsavedReviews } from "./device-data";
import { type Problem, problemOf } from "./failures";
import { readSourceLearning } from "./session";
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
 * session or the first load, it isn't read again with every change, and its
 * data is `fresh` again only once it was read after that.
 */
export function useStartData(
  account: string,
  paused = false,
): { data: StartData | undefined; fresh: boolean } {
  const now = useMinute();
  const data = useLiveQuery(
    () => (paused ? undefined : readStart(now, account)),
    [now, account, paused],
  );
  // The last data stays on screen until fresh data arrives, so the page doesn't
  // go blank when a session ends.
  const last = useRef<{ data: StartData | undefined; fresh: boolean }>({
    data: undefined,
    fresh: false,
  });
  if (paused) last.current.fresh = false;
  else if (data !== undefined) last.current = { data, fresh: true };
  return { data: data ?? last.current.data, fresh: last.current.fresh };
}

/**
 * Only the open source panel needs a plan of its own (SRC-27, DEV-16):
 * undefined until the first read. A paused source's plan is read too (as
 * "none", SRC-21), so the panel's content doesn't give way to the loading
 * card again when it is paused or resumed (DS-12).
 */
export function useSourceLearning(account: string, feedId: string) {
  const minute = useMinute();
  return useLiveQuery(
    () => readSourceLearning(feedId, new Date(), account),
    [account, feedId, minute],
  );
}

/** True once what `started` put on the page is painted; false again without it. */
function usePainted(started: boolean): boolean {
  const [painted, setPainted] = useState(false);
  useEffect(() => {
    if (!started) return;
    let timer: ReturnType<typeof setTimeout>;
    // The frame is drawn after its callbacks, so a task after it comes after the paint.
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => setPainted(true));
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      setPainted(false);
    };
  }, [started]);
  return started && painted;
}

/**
 * The data of **Progress**, kept current as events arrive and days pass
 * (STAT-1), but not read again every minute (DEV-18); null before the first
 * rating or feedback (STAT-2), undefined while it loads. It is read once
 * `started`, when everything above it was read, and that is painted, so it
 * never holds that up (HOME-16).
 */
export function useStatistics(started: boolean): StatisticsData | null | undefined {
  const painted = usePainted(started);
  const day = learningDay(useMinute(), deviceTimeZone());
  return useLiveQuery(() => (painted ? readStatistics(new Date()) : undefined), [day, painted]);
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
