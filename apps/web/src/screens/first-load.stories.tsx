import { FirstLoad } from "./first-load";

export default { title: "Screens / First load" };

const noop = () => {};

/** Loading the account's sources and progress (SYNC-9). */
export const Loading = () => <FirstLoad failed={false} onTryAgain={noop} />;

/** Loading failed (SYNC-10). */
export const Failed = () => <FirstLoad failed onTryAgain={noop} />;
