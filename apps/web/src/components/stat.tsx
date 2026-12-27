/** A number with what it counts, such as "12 came back" for quotes in Progress (STAT-12). */
export function Stat({ value, label }: { value: number; label: string }) {
  return (
    <p className="grid">
      <span className="text-2xl font-semibold leading-tight text-foreground">{value}</span>
      {/* Screen readers read "12 to review", not "12to review"; the grid hides the space. */}{" "}
      <span className="text-muted">{label}</span>
    </p>
  );
}
