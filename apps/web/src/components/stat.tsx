/** A number to notice with what it counts, such as "12 to review" on the start screen (SCH-8). */
export function Stat({ value, label }: { value: number; label: string }) {
  return (
    <p className="grid">
      <span className="text-2xl font-semibold leading-tight text-foreground">{value}</span>
      <span className="text-muted">{label}</span>
    </p>
  );
}
