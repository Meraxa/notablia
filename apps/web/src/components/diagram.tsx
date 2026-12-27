import {
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { DiagramShown } from "@/kinds/diagram";
import { cn } from "@/lib/cn";
import {
  BLANK,
  type DiagramLayout,
  LEAST_WIDTH,
  LINE_HEIGHT,
  layoutDiagram,
  type Measure,
  type PlacedArrowText,
  type PlacedBox,
  type PlacedText,
} from "@/lib/diagram";
import {
  arrowsInWords,
  isEmpty,
  type LabelLook,
  type LabelLooks,
  NO_LOOKS,
} from "@/lib/diagram-words";
import { messages } from "@/messages/en";

/** The place the question is about, also once it shows what was right; undefined leaves the attribute out. */
const isMarked = (look: LabelLook | undefined) =>
  look === "marked" || look === "found" || undefined;

let context: CanvasRenderingContext2D | null | undefined;

/** Measures with the font the drawing has; a rough guess where there is no canvas, as in unit tests. */
function measureIn(element: Element): Measure {
  context ??= document.createElement("canvas").getContext?.("2d") ?? null;
  const { fontFamily } = getComputedStyle(element);
  return (text, size) => {
    if (!context) return text.length * size * 0.6;
    context.font = `600 ${size}px ${fontFamily}`;
    return context.measureText(text).width;
  };
}

const TEXT_LOOKS: Record<LabelLook, string> = {
  hidden: "fill-foreground",
  marked: "fill-foreground",
  found: "fill-success",
  missed: "fill-danger",
};
const PLACE_LOOKS: Record<LabelLook, string> = {
  hidden: "fill-none stroke-line-strong",
  marked: "fill-accent-soft stroke-accent stroke-2",
  found: "fill-surface-raised stroke-success stroke-2",
  missed: "fill-surface-raised stroke-danger",
};

/** Lines of text, or "?" in the marked place (DIA-8). */
function Lines({ text, look }: { text: PlacedText; look: LabelLook | undefined }) {
  if (look === "hidden") return null;
  const lines = look === "marked" ? [messages.diagram.marked] : text.lines;
  return (
    <text
      textAnchor="middle"
      fontSize={text.size}
      className={cn("font-semibold", look ? TEXT_LOOKS[look] : "fill-foreground")}
    >
      {lines.map((line, index) => {
        const y = text.y + (index - (lines.length - 1) / 2) * LINE_HEIGHT + text.size * 0.35;
        return (
          <tspan key={y} x={text.x} y={y}>
            {line}
          </tspan>
        );
      })}
    </text>
  );
}

/** Marks a label that went wrong, so its color never says it alone (DIA-11). */
function Cross({ x, y }: { x: number; y: number }) {
  return (
    <path
      d={`M${x - 4} ${y - 4}l8 8m0-8l-8 8`}
      strokeLinecap="round"
      className="fill-none stroke-danger stroke-2"
    />
  );
}

/** A box, or its empty place, which is as large (DIA-8). */
function Box({ box, look }: { box: PlacedBox; look: LabelLook | undefined }) {
  return (
    <g data-marked={isMarked(look)}>
      <rect
        x={box.x + 1}
        y={box.y}
        width={box.width - 2}
        height={box.height}
        rx={8}
        strokeDasharray={look === "hidden" ? "4 4" : undefined}
        className={look ? PLACE_LOOKS[look] : "fill-surface-raised stroke-line-strong"}
      />
      <Lines text={box.text} look={look} />
      {look === "missed" && <Cross x={box.x + box.width - 11} y={box.y + 11} />}
    </g>
  );
}

/** A text on an arrow, or its empty place, which says nothing about its length (DIA-8). */
function ArrowText({ text, look }: { text: PlacedArrowText; look: LabelLook | undefined }) {
  return (
    <g data-marked={isMarked(look)}>
      {isEmpty(look) && look && (
        <rect
          x={text.blankX - BLANK.halfWidth}
          y={text.y - BLANK.halfHeight}
          width={2 * BLANK.halfWidth}
          height={2 * BLANK.halfHeight}
          rx={6}
          strokeDasharray={look === "hidden" ? "4 4" : undefined}
          className={PLACE_LOOKS[look]}
        />
      )}
      <Lines text={isEmpty(look) ? { ...text, x: text.blankX } : text} look={look} />
      {look === "missed" && <Cross x={text.x + text.halfWidth + 4} y={text.y} />}
    </g>
  );
}

function Drawing({
  layout,
  looks,
  scale,
}: {
  layout: DiagramLayout;
  looks: LabelLooks;
  scale: number;
}) {
  const id = useId();
  const { width, height, boxes, arrows, lifelines } = layout;
  const lookOf = (label: string | null) => (label === null ? undefined : looks.get(label));
  return (
    <svg
      aria-hidden="true"
      width={width * scale}
      height={height * scale}
      viewBox={`0 0 ${width} ${height}`}
      className="block font-ui"
    >
      <defs>
        <marker
          id={`${id}-head`}
          viewBox="0 0 10 10"
          refX={9}
          refY={5}
          markerWidth={7}
          markerHeight={7}
          orient="auto"
        >
          <path d="M0 0 10 5 0 10z" className="fill-muted" />
        </marker>
        {/* Lines stop where a text stands on them, whatever is behind the diagram. */}
        <mask
          id={`${id}-texts`}
          maskUnits="userSpaceOnUse"
          x={0}
          y={0}
          width={width}
          height={height}
        >
          <rect width={width} height={height} fill="white" />
          {arrows.map(({ arrow, text }) => {
            if (!text) return null;
            const { x, halfWidth, halfHeight } = isEmpty(lookOf(arrow.text))
              ? { x: text.blankX, ...BLANK }
              : text;
            return (
              <rect
                key={arrow.number}
                x={x - halfWidth}
                y={text.y - halfHeight}
                width={2 * halfWidth}
                height={2 * halfHeight}
                fill="black"
              />
            );
          })}
        </mask>
      </defs>
      <g mask={`url(#${id}-texts)`}>
        {lifelines.map(({ x, from, to }) => (
          <path
            key={x}
            d={`M${x} ${from}V${to}`}
            strokeDasharray="3 4"
            className="fill-none stroke-line-strong"
          />
        ))}
        {arrows.map(({ arrow, path }) => (
          <path
            key={arrow.number}
            d={path}
            markerEnd={`url(#${id}-head)`}
            className="fill-none stroke-muted"
            strokeWidth={1.5}
          />
        ))}
      </g>
      {boxes.map((box) => (
        <Box key={box.name} box={box} look={lookOf(box.name)} />
      ))}
      {arrows.map(({ arrow, text }) =>
        text ? <ArrowText key={arrow.number} text={text} look={lookOf(arrow.text)} /> : null,
      )}
    </svg>
  );
}

/** The width of its place and how much larger the user's text is than usual, kept as both change. */
function useRoom(place: RefObject<HTMLElement | null>) {
  const [room, setRoom] = useState<{ width: number; scale: number } | null>(null);
  useLayoutEffect(() => {
    const element = place.current;
    if (!element) return;
    const look = () => {
      const scale =
        Number.parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
      const width = element.clientWidth / scale;
      setRoom((now) => (now?.width === width && now.scale === scale ? now : { width, scale }));
    };
    look();
    const observer = new ResizeObserver(look);
    observer.observe(element);
    return () => observer.disconnect();
  }, [place]);
  return room;
}

/**
 * A diagram drawn from its boxes and arrows (DIA-1 to DIA-6), as wide as its
 * place; a place that is too narrow scrolls it sideways. `looks` hides and
 * marks labels in its exercise. Screen readers get its arrows as a list.
 */
export function Diagram({
  diagram,
  looks = NO_LOOKS,
}: {
  diagram: DiagramShown;
  looks?: LabelLooks;
}) {
  const place = useRef<HTMLDivElement>(null);
  const room = useRoom(place);
  const layout = useMemo(() => {
    if (!room || !place.current) return null;
    return layoutDiagram(diagram, room.width, measureIn(place.current));
  }, [diagram, room]);
  const scrolls = room !== null && room.width < LEAST_WIDTH;
  const marked = [...looks].find(([, look]) => look === "marked" || look === "found")?.[0];
  useEffect(() => {
    if (marked === undefined || !layout) return;
    // DIA-13: only as far as needed, and only when it isn't in view.
    place.current
      ?.querySelector("[data-marked]")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [marked, layout]);
  return (
    <div className="grid min-w-0">
      <div
        ref={place}
        data-scrolls-sideways
        className="overflow-x-auto rounded-sm"
        {...(scrolls && { tabIndex: 0, role: "region", "aria-label": messages.diagram.name })}
      >
        {layout && <Drawing layout={layout} looks={looks} scale={room?.scale ?? 1} />}
      </div>
      <ol className="sr-only">
        {arrowsInWords(diagram, looks).map(({ number, words }) => (
          <li key={number}>{words}</li>
        ))}
      </ol>
    </div>
  );
}

/**
 * A diagram with what belongs to it (DIA-13): beside it where there is room,
 * as on a card, and otherwise below it, as in the panel and in Search. It
 * stays in view while a high diagram scrolls.
 */
export function DiagramWith({
  diagram,
  looks,
  children,
}: {
  diagram: DiagramShown;
  looks?: LabelLooks;
  children?: ReactNode;
}) {
  return (
    <div className="@container">
      <div className="grid items-start gap-4 @lg:grid-cols-5 @lg:gap-10">
        <div className="min-w-0 @lg:col-span-3">
          <Diagram diagram={diagram} {...(looks && { looks })} />
        </div>
        {children && (
          <div className="grid gap-3 @lg:sticky @lg:top-6 @lg:col-span-2">{children}</div>
        )}
      </div>
    </div>
  );
}
