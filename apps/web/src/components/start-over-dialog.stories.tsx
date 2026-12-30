import type { Loss } from "@/lib/item-actions";
import type { SourceLoss } from "@/lib/start-over";
import { messages } from "@/messages/en";
import { StartOverDialog } from "./start-over-dialog";

export default { title: "Components / Start over dialog" };

const noop = () => {};

const Items = ({ loss }: { loss: Loss }) => (
  <StartOverDialog
    open
    onOpenChange={noop}
    title={messages.startOver.title(loss)}
    text={messages.startOver.text(loss)}
    onStartOver={noop}
  />
);

/** One item with a schedule (SCH-33). */
export const OneItem = () => (
  <Items loss={{ name: "thorough", items: 1, schedules: 1, marks: 0 }} />
);

const Source = ({ title, loss }: { title: string; loss: SourceLoss }) => (
  <StartOverDialog
    open
    onOpenChange={noop}
    title={messages.startOver.source.title(title)}
    text={messages.startOver.source.text(loss)}
    onStartOver={noop}
  />
);

/** A whole vocabulary (SRC-48). */
export const Vocabulary = () => (
  <Source title="English vocabulary" loss={{ schedules: 306, lessons: 0, marks: 40 }} />
);

/** A course, whose lessons are unfinished again (CRS-20). */
export const Course = () => (
  <Source title="How notablia works" loss={{ schedules: 9, lessons: 3, marks: 1 }} />
);

/** Several items, some with a schedule and some marked. */
export const SeveralItems = () => (
  <Items loss={{ name: null, items: 23, schedules: 18, marks: 7 }} />
);
