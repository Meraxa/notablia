import type { Loss } from "@/lib/item-actions";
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

/** Several items, some with a schedule and some marked. */
export const SeveralItems = () => (
  <Items loss={{ name: null, items: 23, schedules: 18, marks: 7 }} />
);
