import { LearnAgain } from "./learn-again";

export default { title: "Components / Learn again" };

/** Below the status of a marked item (SCH-31); without a mark there is nothing to show. */
export const Marked = () => <LearnAgain onLearnAgain={() => Promise.resolve()} />;
