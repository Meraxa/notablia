import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { type UnsavedReviews, unsavedReviews } from "./device-data";
import { readSettings, type Settings } from "./settings";
import { readStart, type StartData } from "./start";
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
 * The Today and Sources screens' data, kept current as sources arrive,
 * settings change and time passes; undefined while it loads. The account's
 * ID seeds the daily draw of quotes (RES-5). While `paused`, such as during a
 * session, it isn't read again with every rating.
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
 * The Statistics screen's data, kept current as events arrive and days pass
 * (STAT-1); null before the first rating or feedback (STAT-2), undefined
 * while it loads.
 */
export function useStatistics(): StatisticsData | null | undefined {
  const now = useMinute();
  return useLiveQuery(() => readStatistics(now), [now]);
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
