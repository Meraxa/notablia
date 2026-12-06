import { useLiveQuery } from "dexie-react-hooks";
import { unsavedReviewCount } from "./device-data";

/** Reviews not yet saved to the account, kept current as ratings are added (ACC-11, DEV-4). */
export function useUnsavedReviewCount(): number {
  return useLiveQuery(unsavedReviewCount, [], 0);
}
