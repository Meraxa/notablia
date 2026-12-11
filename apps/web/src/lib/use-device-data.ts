import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState } from "react";
import { unsavedReviewCount } from "./device-data";
import { readSettings, type Settings } from "./settings";
import { readStart, type StartData } from "./start";

/** Reviews and feedback not yet saved to the account, kept current as they are added (ACC-11, DEV-4). */
export function useUnsavedReviewCount(): number {
  return useLiveQuery(unsavedReviewCount, [], 0);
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

/** The settings on this device, kept current as they change (SET-3); undefined while they load. */
export function useSettings(): Settings | undefined {
  return useLiveQuery(() => readSettings(), []);
}
