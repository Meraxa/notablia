import { LeaveLessonDialog } from "./leave-lesson-dialog";

export default { title: "Components / Leave lesson dialog" };

const noop = () => {};

/** Leaving a lesson drops its answers (CRS-10). */
export const Open = () => <LeaveLessonDialog open onOpenChange={noop} onLeave={noop} />;
