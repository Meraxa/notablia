/** Units of the drawing per bar, and the height of the highest one; the SVG stretches to its box. */
const SLOT = 10;
const HEIGHT = 100;
/** The least height of a bar, so that one card doesn't look like none next to a busy day. */
const LEAST = 2;

type BarChartProps = {
  /** One bar each, with its name for screen readers, such as "24 December: 21". At least one is above 0. */
  bars: readonly { name: string; value: number }[];
  /** What the first and the last bar are, named below the chart. */
  first: string;
  last: string;
};

/**
 * Bars for a number per day (STAT-13): the highest fills the height, under a
 * line with its number, and a day with 0 has none. Screen readers get the
 * days as a list instead (STAT-14).
 */
export function BarChart({ bars, first, last }: BarChartProps) {
  const max = Math.max(...bars.map((bar) => bar.value));
  return (
    <div className="relative">
      <div aria-hidden="true" className="text-xs text-muted">
        <p className="border-b border-dashed border-line-strong">{max}</p>
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${bars.length * SLOT} ${HEIGHT}`}
          preserveAspectRatio="none"
          className="block h-28 w-full border-b border-line-strong"
        >
          {bars.map(({ name, value }, index) => {
            const height = Math.max((value / max) * HEIGHT, LEAST);
            return value > 0 ? (
              <rect
                key={name}
                x={index * SLOT + 1}
                y={HEIGHT - height}
                width={SLOT - 2}
                height={height}
                className="fill-accent-2"
              />
            ) : null;
          })}
        </svg>
        <p className="flex justify-between gap-4 pt-1">
          <span>{first}</span>
          <span>{last}</span>
        </p>
      </div>
      <ul className="sr-only">
        {bars.map(({ name }) => (
          <li key={name}>{name}</li>
        ))}
      </ul>
    </div>
  );
}
