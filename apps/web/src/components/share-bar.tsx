import { cn } from "@/lib/cn";

const WIDTH = 100;
const HEIGHT = 10;
/** The space between two parts, and about the least a part that isn't empty gets. */
const GAP = 0.75;
const LEAST = 0.5;

/** The parts' colors in order, as the marker before a part's words and in the bar. */
const COLORS = [
  { marker: "bg-accent-2", part: "fill-accent-2" },
  { marker: "bg-accent", part: "fill-accent" },
  { marker: "bg-line-strong", part: "fill-line-strong" },
] as const;

type Part = {
  value: number;
  /** The part in words, with its number, such as "6 known". */
  text: string;
};

/**
 * How a whole splits into three parts, such as a source's items into known,
 * learning and not started (STAT-11): each part in words with a marker in its
 * color, and below them a bar with the parts in the same order, so the color
 * never says something alone (STAT-14). Screen readers read the words.
 * `barOnly` leaves the words out where the numbers stand beside it.
 */
export function ShareBar({
  parts,
  barOnly = false,
}: {
  parts: readonly [Part, Part, Part];
  barOnly?: boolean;
}) {
  const shown = parts.flatMap(({ value }, index) =>
    value > 0 ? [{ value, className: COLORS[index].part }] : [],
  );
  // The parts share what the gaps between them leave, a tiny one still visible.
  const room = WIDTH - GAP * (shown.length - 1);
  const total = shown.reduce((sum, { value }) => sum + value, 0);
  const wanted = shown.map(({ value }) => Math.max((value / total) * room, LEAST));
  const scale = room / wanted.reduce((sum, width) => sum + width, 0);
  let x = 0;
  const drawn = shown.map(({ className }, index) => {
    const width = wanted[index] * scale;
    const start = x;
    x += width + GAP;
    return { className, start, width };
  });
  return (
    <div className="grid gap-2">
      {!barOnly && (
        <ul className="flex flex-wrap gap-x-4 text-sm text-muted">
          {parts.map(({ text }, index) => (
            <li key={COLORS[index].part} className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={cn("size-2.5 rounded-full", COLORS[index].marker)}
              />
              {text}
            </li>
          ))}
        </ul>
      )}
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="none"
        className="block h-2.5 w-full"
      >
        {drawn.map(({ className, start, width }) => (
          <rect
            key={className}
            x={start}
            y={0}
            width={width}
            height={HEIGHT}
            className={className}
          />
        ))}
      </svg>
    </div>
  );
}
