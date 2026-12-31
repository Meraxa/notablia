import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/cn";

/** A list of rows divided by lines, such as common feeds in Add something to learn. */
export function List({ children }: { children: ReactNode }) {
  return <ul className="grid divide-y divide-line">{children}</ul>;
}

/** A row of a `List`: a name and, at the end, a detail in muted text. */
export function ListRow({ title, detail }: { title: string; detail: string }) {
  return (
    <li className="flex items-baseline justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <span className="text-foreground wrap-anywhere">{title}</span>
      <span className="shrink-0 text-muted">{detail}</span>
    </li>
  );
}

/** The detail of something to learn: in a narrow window it wraps, so the name keeps its room (HOME-19). */
const CONTENT_DETAIL = "ml-auto max-w-28 shrink-0 text-right text-muted lg:max-w-none";

/** What a row says about something to learn: its name in the content font, and a line below it. */
function RowText({
  title,
  titleLang,
  content,
  description,
}: {
  title: string;
  titleLang?: string | undefined;
  content: boolean;
  description?: ReactNode;
}) {
  const name = (
    <span
      className={cn("wrap-anywhere", content && "line-clamp-2 font-content font-semibold")}
      lang={titleLang}
    >
      {title}
    </span>
  );
  if (!description) return name;
  return (
    <span className="grid gap-1">
      {name}
      <span className={cn("text-sm text-muted", content && "line-clamp-2 wrap-anywhere")}>
        {description}
      </span>
    </span>
  );
}

/**
 * A row of a `List` that opens something, such as a source on the Sources
 * screen: its name, a detail in muted text and a chevron, all one button.
 * A `description` adds a line under the name, such as a common feed's in the
 * catalog (CF-4); `disabled` shows it but can't be selected, such as offline (CF-6).
 * `content` is for something to learn: its name is in the content font, and
 * the name and the description end after two lines each, such as a long quote (SRC-29).
 */
export function ListRowButton({
  id,
  title,
  titleLang,
  content = false,
  description,
  detail,
  disabled = false,
  onSelect,
}: {
  id?: string;
  title: string;
  titleLang?: string;
  content?: boolean;
  description?: ReactNode;
  detail?: string;
  disabled?: boolean;
  onSelect: () => void;
}) {
  return (
    <li className="py-1 first:pt-0 last:pb-0">
      <Button id={id} variant="row" disabled={disabled} onClick={onSelect}>
        <RowText title={title} titleLang={titleLang} content={content} description={description} />
        {detail && (
          <span className={content ? CONTENT_DETAIL : "ml-auto shrink-0 text-muted"}>{detail}</span>
        )}
        <ChevronRight
          aria-hidden="true"
          className={detail ? "size-5 shrink-0 text-muted" : "ml-auto size-5 shrink-0 text-muted"}
        />
      </Button>
    </li>
  );
}

/**
 * A row of a `List` of things to learn that can be selected (SRC-42): what a
 * `ListRowButton` with `content` says, all one checkbox.
 */
export function ListRowCheckbox({
  id,
  title,
  titleLang,
  description,
  detail,
  checked,
  busy,
  onToggle,
}: {
  id?: string;
  title: string;
  titleLang?: string;
  description?: ReactNode;
  detail: string;
  checked: boolean;
  busy?: boolean;
  onToggle: (shift: boolean) => void;
}) {
  return (
    <li className="grid py-1 first:pt-0 last:pb-0">
      <Checkbox id={id} checked={checked} busy={busy ?? false} onToggle={onToggle}>
        <RowText title={title} titleLang={titleLang} content description={description} />
        <span className={CONTENT_DETAIL}>{detail}</span>
      </Checkbox>
    </li>
  );
}
