import { CommandText } from "@/components/command-text";
import { Markdown } from "@/components/markdown";
import { Text } from "@/components/text";
import type { FieldValue } from "@/lib/changes";
import { messages } from "@/messages/en";

type FieldChangeProps = {
  /** The field's name, such as "Explanation". */
  label: string;
  before: FieldValue | null;
  after: FieldValue | null;
};

function Value({ value }: { value: FieldValue }) {
  // Not the feed's words, so not in the content serif.
  if (value.described) return <Text>{value.text}</Text>;
  if (value.code) return <CommandText>{value.text}</CommandText>;
  return value.markdown ? (
    <Markdown>{value.text}</Markdown>
  ) : (
    <p className="font-content leading-relaxed wrap-anywhere">{value.text}</p>
  );
}

/**
 * One changed field of an item (UPD-8): its name, then its old value under
 * **Before** and its new one under **Now**, each with a line on its left. A
 * value that is gone or new leaves its side out.
 */
export function FieldChange({ label, before, after }: FieldChangeProps) {
  const m = messages.changes;
  return (
    <div className="grid gap-2">
      <p className="text-sm text-muted">{label}</p>
      {before && (
        <div className="grid gap-1 border-l-4 border-line-strong pl-3">
          <p className="text-xs font-semibold text-muted uppercase">{m.before}</p>
          <Value value={before} />
        </div>
      )}
      {after && (
        <div className="grid gap-1 border-l-4 border-accent-2 pl-3">
          <p className="text-xs font-semibold text-muted uppercase">{m.now}</p>
          <Value value={after} />
        </div>
      )}
    </div>
  );
}
