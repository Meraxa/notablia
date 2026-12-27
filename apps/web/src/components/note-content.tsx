import { X } from "lucide-react";
import { useId } from "react";
import { CommandText } from "@/components/command-text";
import { DiagramWith } from "@/components/diagram";
import { Markdown } from "@/components/markdown";
import { Picture } from "@/components/picture";
import { Text } from "@/components/text";
import type { NoteShown } from "@/kinds";
import type { ComparisonShown } from "@/kinds/comparison";
import type { ListShown } from "@/kinds/list";
import type { LoadedPicture } from "@/lib/pictures";
import { messages } from "@/messages/en";

/** Marks an entry or a statement the user got wrong (EX-12). */
function Wrong() {
  return (
    <>
      {" "}
      <X aria-hidden="true" className="inline size-4 text-danger" />
      <span className="sr-only">{messages.exercise.wrong}</span>
    </>
  );
}

/**
 * A list's entries, numbered when their order matters, each with its detail
 * below it. A part of a list starts with its own number, and `wrong` marks
 * entries by their text (EX-12).
 */
export function Entries({
  ordered,
  entries,
  start = 1,
  wrong,
}: Pick<ListShown, "ordered" | "entries"> & { start?: number; wrong?: ReadonlySet<string> }) {
  const items = entries.map(({ text, detail }) => (
    <li key={text} className="wrap-anywhere">
      <span className={detail ? "font-semibold" : ""}>{text}</span>
      {wrong?.has(text) && <Wrong />}
      {detail && (
        <Text tone="muted" size="sm">
          {detail}
        </Text>
      )}
    </li>
  ));
  const look = "grid gap-2 pl-6 font-content leading-relaxed text-foreground";
  return ordered ? (
    <ol start={start} className={`${look} list-decimal`}>
      {items}
    </ol>
  ) : (
    <ul className={`${look} list-disc`}>{items}</ul>
  );
}

/** One side of a comparison with the statements that are true for it. */
function Side({
  side,
  statements,
  wrong,
}: {
  side: string;
  statements: readonly string[];
  wrong?: ReadonlySet<string> | undefined;
}) {
  const id = useId();
  return (
    <div className="grid min-w-0 flex-1 basis-32 content-start gap-1">
      <p id={id} className="font-content font-semibold text-foreground wrap-anywhere">
        {side}
      </p>
      <ul
        aria-labelledby={id}
        className="grid list-disc gap-1 pl-5 font-content leading-relaxed text-foreground"
      >
        {statements.map((text) => (
          <li key={text} className="wrap-anywhere">
            {text}
            {wrong?.has(text) && <Wrong />}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A comparison's sides next to each other, wrapping on a phone; `wrong` marks statements by their text. */
export function Sides({
  sides,
  statements,
  wrong,
}: Pick<ComparisonShown, "sides" | "statements"> & { wrong?: ReadonlySet<string> }) {
  return (
    <div className="flex flex-wrap gap-4">
      {sides.map((side) => (
        <Side
          key={side}
          side={side}
          statements={statements.flatMap((statement) =>
            statement.side === side ? [statement.text] : [],
          )}
          wrong={wrong}
        />
      ))}
    </div>
  );
}

/**
 * What an item from notes shows under its headline, the same on its card, in
 * Search and in the changes view: a concept's explanation with its picture
 * above it, a command, a list's entries, a comparison's sides next to each
 * other, or a diagram with its note beside it; then its other names or commands, and its note.
 */
export function NoteContent({
  content,
  picture = null,
}: {
  content: NoteShown;
  /** A concept's picture; its description stands in until it is on the device (MEDIA-10). */
  picture?: LoadedPicture | null | undefined;
}) {
  const m = messages.note;
  switch (content.kind) {
    case "concept":
      return (
        <>
          {content.image && <Picture picture={picture} alt={content.image.alt} size="large" />}
          <Markdown>{content.body}</Markdown>
          {content.accept.length > 0 && <Text tone="muted">{m.alsoCalled(content.accept)}</Text>}
        </>
      );
    case "command":
      return (
        <>
          <CommandText>{content.command}</CommandText>
          {content.accept.length > 0 && (
            <div className="grid gap-1">
              <Text tone="muted" size="sm">
                {m.alsoRight}
              </Text>
              <CommandText>{content.accept.join("\n")}</CommandText>
            </div>
          )}
          {content.note && <Markdown>{content.note}</Markdown>}
        </>
      );
    case "list":
      return (
        <>
          <Entries ordered={content.ordered} entries={content.entries} />
          {content.note && <Markdown>{content.note}</Markdown>}
        </>
      );
    case "comparison":
      return (
        <>
          <Sides sides={content.sides} statements={content.statements} />
          {content.note && <Markdown>{content.note}</Markdown>}
        </>
      );
    case "diagram":
      return (
        <DiagramWith diagram={content}>
          {content.note && <Markdown>{content.note}</Markdown>}
        </DiagramWith>
      );
  }
}
