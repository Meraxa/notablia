import { useId } from "react";
import { CommandText } from "@/components/command-text";
import { Markdown } from "@/components/markdown";
import { Picture } from "@/components/picture";
import { Text } from "@/components/text";
import type { NoteShown } from "@/kinds";
import type { LoadedPicture } from "@/lib/pictures";
import { messages } from "@/messages/en";

/** A list's entries, numbered when their order matters, each with its detail below it. */
function Entries({ ordered, entries }: Pick<NoteShown & { kind: "list" }, "ordered" | "entries">) {
  const List = ordered ? "ol" : "ul";
  return (
    <List
      className={`grid gap-2 pl-6 font-content leading-relaxed text-foreground ${ordered ? "list-decimal" : "list-disc"}`}
    >
      {entries.map(({ text, detail }) => (
        <li key={text} className="wrap-anywhere">
          <span className={detail ? "font-semibold" : ""}>{text}</span>
          {detail && (
            <Text tone="muted" size="sm">
              {detail}
            </Text>
          )}
        </li>
      ))}
    </List>
  );
}

/** One side of a comparison with the statements that are true for it. */
function Side({ side, statements }: { side: string; statements: readonly string[] }) {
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
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * What an item from notes shows under its headline, the same on its card, in
 * Search and in the changes view: a concept's explanation with its picture
 * above it, a command, a list's entries, or a comparison's sides next to each
 * other; then its other names or commands, and its note.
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
          <div className="flex flex-wrap gap-4">
            {content.sides.map((side) => (
              <Side
                key={side}
                side={side}
                statements={content.statements.flatMap((statement) =>
                  statement.side === side ? [statement.text] : [],
                )}
              />
            ))}
          </div>
          {content.note && <Markdown>{content.note}</Markdown>}
        </>
      );
  }
}
