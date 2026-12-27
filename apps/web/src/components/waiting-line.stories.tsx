import { Bot, RefreshCw } from "lucide-react";
import { WaitingLine } from "./waiting-line";

export default { title: "Components / Waiting line" };

const noop = () => {};

export const Both = () => (
  <div className="flex flex-wrap gap-4">
    <WaitingLine icon={Bot} onReview={noop} onLater={noop}>
      Your agent wrote a new source: Kubernetes basics.
    </WaitingLine>
    <WaitingLine icon={RefreshCw} onReview={noop} onLater={noop}>
      Updates for 2 sources
    </WaitingLine>
  </div>
);

export const LongTitle = () => (
  <WaitingLine icon={Bot} onReview={noop} onLater={noop}>
    Your agent wrote a new source: The history of navigation at sea, from the stars to satellites,
    for people who get lost on the way to work.
  </WaitingLine>
);
