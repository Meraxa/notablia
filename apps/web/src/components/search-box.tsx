import { SearchIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Heading } from "@/components/heading";
import { ItemActions } from "@/components/item-actions";
import { Key } from "@/components/key";
import { SearchResult, type StatusLine } from "@/components/search-result";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OptionList } from "@/components/ui/option-list";
import { SegmentedControl } from "@/components/ui/segmented-control";
import type { ShownContent } from "@/kinds";
import { cn } from "@/lib/cn";
import type { LoadedPicture } from "@/lib/pictures";
import type { PolicyFilter } from "@/lib/search";
import type { Clip } from "@/lib/sound";
import { messages } from "@/messages/en";

/** A result as Search lists and shows it. */
export type ResultView = {
  key: string;
  headline: string;
  source: string;
  policy: "memorize" | "resurface" | "reference" | "study";
  content: ShownContent;
  /** One line, or one for each direction of a word (SEARCH-13). */
  status: readonly StatusLine[];
  url: string | null;
  /** Opens a lesson that is finished or next (SEARCH-11, CRS-11); null otherwise. */
  onOpenLesson: (() => void) | null;
  /** Marks an item to memorize, or takes a marked one back (SCH-31); null for the others. */
  marking?: { marked: boolean; onMark: (kind: "mark" | "unmark") => Promise<void> } | null;
  /** Plays a word; null while it has no sound on the device (VOC-17). */
  onPlay?: (() => void) | null;
  /** A quote's clip; null while it has none on the device (QUO-9). */
  clip?: Clip | null;
  /** The picture of the chosen result; undefined while it is read, null while it isn't on the device. */
  picture?: LoadedPicture | null | undefined;
};

/** Which list shows (SEARCH-7 to SEARCH-9). */
export type SearchList =
  /** A query's results, with how many there are. */
  | { kind: "results"; total: number }
  /** The recently opened items. */
  | { kind: "recent" }
  /** Nothing opened yet: a hint and the reference items. */
  | { kind: "first" }
  /** One policy's items, with how many there are. */
  | { kind: "policy"; policy: Exclude<PolicyFilter, "all">; total: number };

type SearchBoxProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** False before the first source: Search offers to add one instead (SEARCH-10). */
  hasSources: boolean;
  onAddSource: () => void;
  query: string;
  onQueryChange: (query: string) => void;
  filter: PolicyFilter;
  onFilterChange: (filter: PolicyFilter) => void;
  /** The user has a course: the filter offers Lessons (SEARCH-4). */
  courses: boolean;
  /** Null while the items are read. */
  list: SearchList | null;
  /** The results listed, at most 50 more than before each Show more (SEARCH-7). */
  results: readonly ResultView[];
  more: boolean;
  onShowMore: () => void;
  /** The chosen result, whose content shows beside the list (SEARCH-11). */
  chosen: string | null;
  /** `opened` when the user meant it, so it joins the history (SEARCH-12). */
  onChoose: (key: string, opened: boolean) => void;
};

const filters = (courses: boolean) =>
  (["all", "study", "memorize", "resurface", "reference"] as const)
    .filter((value) => courses || value !== "study")
    .map((value) => ({ value, label: messages.search.filters[value] }));

function title(list: SearchList): string {
  const m = messages.search;
  switch (list.kind) {
    case "results":
      return m.results;
    case "recent":
      return m.recent;
    case "first":
      return m.referenceItems;
    case "policy":
      return m.filters[list.policy];
  }
}

/** How many results there are, announced as it changes (SEARCH-7); empty for the lists without a count. */
function count(list: SearchList): string {
  if (list.kind !== "results" && list.kind !== "policy") return "";
  return list.total > 0 ? messages.search.count(list.total) : messages.search.nothing;
}

/** True where a key belongs to what has the focus, such as a text field. */
const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.matches("input, textarea, select, [contenteditable]");

/**
 * The search field in the bar (SEARCH-1 to SEARCH-15), reached with `/`. Its
 * results open below it, over the page: the list with the policy filter, and
 * beside it the content of the chosen one. The arrow keys choose another while
 * the field keeps the focus, Enter goes to the content, and Escape closes.
 * They are as wide as the container around the box needs to allow: it is `relative`.
 */
export function SearchBox(props: SearchBoxProps) {
  const { open, onOpenChange, list, results, chosen, onChoose } = props;
  const m = messages.search;
  const box = useRef<HTMLElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [announced, setAnnounced] = useState("");
  const result = results.find(({ key }) => key === chosen) ?? results[0];

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || isTyping(event.target)) return;
      if (document.querySelector("[role=dialog], [role=alertdialog], [role=menu]")) return;
      event.preventDefault();
      field.current?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) onOpenChange(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [onOpenChange]);

  // Escape closes the results wherever the focus is, also after a click on their text (SEARCH-15).
  useEffect(() => {
    if (!open) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      field.current?.focus();
      onOpenChange(false);
    };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [open, onOpenChange]);

  function move(by: 1 | -1) {
    const at = results.findIndex(({ key }) => key === result?.key);
    const next = results[Math.min(Math.max(at + by, 0), results.length - 1)];
    if (!next) return;
    onChoose(next.key, false);
    box.current
      ?.querySelector(`[role=radio][value="${CSS.escape(next.key)}"]`)
      ?.scrollIntoView({ block: "nearest" });
    setAnnounced(`${next.headline}, ${m.detail(next.source, next.policy)}`);
  }

  return (
    <search
      ref={box}
      className="block"
      onBlur={(event) => {
        // Tab past the last control closes it; a click beside it does too (above).
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          onOpenChange(false);
        }
      }}
    >
      <div className="relative">
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute top-3 left-4 size-5 text-muted"
        />
        <Input
          ref={field}
          type="search"
          aria-label={m.field}
          placeholder={m.field}
          autoComplete="off"
          spellCheck={false}
          value={props.query}
          className="rounded-full pr-10 pl-11"
          onFocus={() => onOpenChange(true)}
          onClick={() => onOpenChange(true)}
          onChange={(event) => {
            onOpenChange(true);
            props.onQueryChange(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              onOpenChange(true);
              move(event.key === "ArrowDown" ? 1 : -1);
            } else if (event.key === "Enter" && result) {
              event.preventDefault();
              onChoose(result.key, true);
              document.getElementById("search-result")?.focus();
            } else if (event.key === "Escape") {
              // Otherwise the browser empties the field.
              event.preventDefault();
            }
          }}
        />
        {props.query === "" && (
          <span className="pointer-events-none absolute top-2.5 right-4">
            <Key>/</Key>
          </span>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {announced}
      </p>
      {open && (
        <div
          id="search-results"
          className={cn(
            "absolute top-full right-4 left-4 z-10 mt-2 ml-auto flex max-h-below-bar flex-col overflow-y-auto rounded-lg border border-line bg-surface-raised shadow-md lg:right-8 lg:left-8 lg:overflow-hidden",
            // With a result, its content stands beside the list.
            result ? "max-w-xl" : "max-w-md",
          )}
        >
          {props.hasSources ? (
            list && <Results {...props} list={list} result={result} />
          ) : (
            <div className="grid justify-items-start gap-4 p-6">
              <Text>{m.noSources}</Text>
              <Button onClick={props.onAddSource}>{messages.library.add}</Button>
            </div>
          )}
        </div>
      )}
    </search>
  );
}

function Results({
  courses,
  filter,
  onFilterChange,
  list,
  results,
  result,
  more,
  onShowMore,
  onChoose,
}: SearchBoxProps & { list: SearchList; result: ResultView | undefined }) {
  const m = messages.search;
  return (
    <>
      <div className="border-b border-line p-3">
        <SegmentedControl
          label={m.filter}
          options={filters(courses)}
          value={filter}
          onValueChange={onFilterChange}
        />
      </div>
      <div className={cn("grid min-h-0 lg:max-h-128 lg:grid-rows-1", result && "lg:grid-cols-5")}>
        <div
          className={cn(
            "grid content-start gap-3 border-line p-3 lg:min-h-0 lg:overflow-y-auto",
            result && "lg:col-span-2 lg:border-r",
          )}
        >
          <div className="grid gap-1 px-3">
            {(results.length > 0 || list.kind !== "first") && <Heading>{title(list)}</Heading>}
            {list.kind === "first" && (
              <Text tone="muted" size="sm">
                {m.hint}
              </Text>
            )}
            <div aria-live="polite">
              {count(list) && (
                <Text tone="muted" size="sm">
                  {count(list)}
                </Text>
              )}
            </div>
          </div>
          {results.length > 0 && (
            <OptionList
              label={m.choose}
              value={result?.key ?? null}
              onValueChange={onChoose}
              options={results.map(({ key, headline, source, policy, content }) => ({
                value: key,
                content: (
                  <>
                    <span
                      lang={content.kind === "vocab" ? content.word.language : undefined}
                      className="truncate font-content font-semibold"
                    >
                      {headline}
                    </span>
                    <span className="truncate text-sm text-muted">{m.detail(source, policy)}</span>
                  </>
                ),
              }))}
            />
          )}
          {more && <Button onClick={onShowMore}>{m.showMore}</Button>}
        </div>
        {result && (
          <div className="p-6 lg:col-span-3 lg:min-h-0 lg:overflow-y-auto">
            <SearchResult
              key={result.key}
              headline={result.headline}
              source={result.source}
              policy={result.policy}
              content={result.content}
              status={result.status}
              url={result.url}
              actions={
                <>
                  {result.marking && <ItemActions status={result.status} {...result.marking} />}
                  {result.onOpenLesson && (
                    <Button onClick={result.onOpenLesson}>{m.openLesson}</Button>
                  )}
                </>
              }
              onPlay={result.onPlay}
              clip={result.clip}
              picture={result.picture}
            />
          </div>
        )}
      </div>
    </>
  );
}
