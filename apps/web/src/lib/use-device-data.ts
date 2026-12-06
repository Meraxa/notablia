import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { unsavedReviewCount } from "./device-data";
import { readStart, type StartData } from "./start";

/** Reviews not yet saved to the account, kept current as ratings are added (ACC-11, DEV-4). */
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

/** The start screen's data, kept current as sources arrive and time passes; undefined while it loads. */
export function useStartData(): StartData | undefined {
  const now = useMinute();
  return useLiveQuery(() => readStart(now), [now]);
}
