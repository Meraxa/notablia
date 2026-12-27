import type { LabelLook } from "@/lib/diagram-words";
import { Diagram, DiagramWith } from "./diagram";
import { Markdown } from "./markdown";
import {
  CIRCLE,
  FLOW,
  HANDSHAKE,
  HIGHEST_FLOW,
  LONG_EXCHANGE,
  WIDEST_FLOW,
} from "./note-content.sample";

export default { title: "Components / Diagram" };

const looks = (...entries: [string, LabelLook][]) => new Map(entries);
/** As wide as on a card. */
const place = "max-w-md rounded-lg bg-surface p-4";

/** Boxes from top to bottom, two of them side by side (DIA-2). */
export const Flow = () => (
  <div className={place}>
    <Diagram diagram={FLOW.content} />
  </div>
);

/** The last arrow goes back beside the boxes (DIA-3). */
export const Circle = () => (
  <div className={place}>
    <Diagram diagram={CIRCLE.content} />
  </div>
);

export const Sequence = () => (
  <div className={place}>
    <Diagram diagram={HANDSHAKE.content} />
  </div>
);

export const Widest = () => (
  <div className={place}>
    <Diagram diagram={WIDEST_FLOW.content} />
  </div>
);

export const Highest = () => (
  <div className={place}>
    <Diagram diagram={HIGHEST_FLOW.content} />
  </div>
);

export const LongExchange = () => (
  <div className={place}>
    <Diagram diagram={LONG_EXCHANGE.content} />
  </div>
);

/** Empty places, and the one the question is about (DIA-8). */
export const Hidden = () => (
  <div className={place}>
    <Diagram
      diagram={FLOW.content}
      looks={looks(["CDN", "hidden"], ["Reverse proxy", "marked"], ["Database", "hidden"])}
    />
  </div>
);

/** After a wrong choice, what was right (DIA-10). */
export const Found = () => (
  <div className={place}>
    <Diagram
      diagram={FLOW.content}
      looks={looks(["CDN", "hidden"], ["Reverse proxy", "found"], ["Database", "hidden"])}
    />
  </div>
);

export const HiddenTexts = () => (
  <div className={place}>
    <Diagram
      diagram={HANDSHAKE.content}
      looks={looks(["SYN", "hidden"], ["SYN-ACK", "marked"], ["ACK", "hidden"])}
    />
  </div>
);

/** The mistakes at the end, each with a cross (DIA-11). */
export const Missed = () => (
  <div className="grid max-w-page gap-6 lg:grid-cols-2">
    <div className={place}>
      <Diagram diagram={FLOW.content} looks={looks(["Reverse proxy", "missed"])} />
    </div>
    <div className={place}>
      <Diagram diagram={HANDSHAKE.content} looks={looks(["ACK", "missed"])} />
    </div>
  </div>
);

/** What belongs to it stands beside it on a card (DIA-13). */
export const WithNote = () => (
  <div className="max-w-xl rounded-lg bg-surface p-12">
    <DiagramWith diagram={FLOW.content}>
      <Markdown>{FLOW.content.note ?? ""}</Markdown>
    </DiagramWith>
  </div>
);
