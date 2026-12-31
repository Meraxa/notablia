import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Card } from "@/components/card";
import { Heading } from "@/components/heading";
import { List, ListRowButton } from "@/components/list";
import { Text } from "@/components/text";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { headline, vocabContent } from "@/kinds";
import type { ItemRow } from "@/lib/db";
import { wordsOf } from "@/lib/search";
import type { BrowseCounts, BrowseRow, BrowseState } from "@/lib/source-items";
import { messages } from "@/messages/en";

export const SOURCE_ITEMS_HEADING = "source-items-heading";
export const SELECT_ITEMS_BUTTON = "source-items-select";
export const sourceItemRowId = (id: string) => `source-item-${id}`;

const m = messages.sourceItems;
const STATES = ["all", "notStarted", "learning", "known", "neverAsked"] as const;

type ListControlsProps = {
  text: string;
  state: BrowseState;
  /** Null without items to memorize: then there is no choice (SRC-31). */
  counts: BrowseCounts | null;
  onText: (text: string) => void;
  onState: (state: BrowseState) => void;
};

/** **Filter** and the state choice, the same to read a source and to select items in it (SRC-41). */
export function ListControls({ text, state, counts, onText, onState }: ListControlsProps) {
  return (
    <>
      <TextField
        label={m.filter}
        value={text}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => onText(event.currentTarget.value)}
      />
      {counts && (
        <SegmentedControl
          label={m.state}
          // Only once there is something the user set aside, or while they look at it.
          options={STATES.filter(
            (value) => value !== "neverAsked" || counts.neverAsked > 0 || state === "neverAsked",
          ).map((value) => ({
            value,
            label: m.states[value],
            count: {
              text: m.count(counts[value]),
              name: m.stateCount(m.states[value], counts[value]),
            },
          }))}
          value={state}
          onValueChange={onState}
        />
      )}
    </>
  );
}

/** What stands at the end of a row (SRC-29). */
export function rowDetail({ item, state, marked }: BrowseRow): string {
  if (marked) return m.states.neverAsked;
  if (state) return m.states[state];
  return item.policy === "resurface" ? m.quote : m.reference;
}

type SourceItemsCardProps =
  | { kind: "unsupported" }
  | {
      kind: "list";
      text: string;
      state: BrowseState;
      counts: BrowseCounts | null;
      rows: readonly BrowseRow[];
      limit: number;
      onText: (text: string) => void;
      onState: (state: BrowseState) => void;
      onMore: () => void;
      onOpen: (item: ItemRow) => void;
      /** Opens the list for selecting; undefined without items to memorize (SRC-41). */
      onSelect?: (() => void) | undefined;
      /** How many items are selected already (SRC-43). */
      selected?: number;
    };

/** How many rows match, or what helps when none does (SRC-32). */
export function matchText(rows: readonly BrowseRow[], text: string, state: BrowseState): string {
  if (rows.length > 0) {
    const marked = state === "known" ? rows.filter((row) => row.marked).length : 0;
    return marked > 0 ? m.known(rows.length, marked) : messages.search.count(rows.length);
  }
  if (state === "all") return m.none;
  return wordsOf(text).length > 0 ? m.noneInState : m.emptyState;
}

/**
 * The count above the rows (SRC-32). Its live region is empty until the count
 * changes: one that appears together with its text could be read out over the
 * heading or the row that takes the focus. From then on it speaks for the
 * visible text, so screen readers never find the count twice. Beside it stands
 * what can be done with the matches.
 */
export function MatchCount({ text, children }: { text: string; children?: ReactNode }) {
  const [initial, setInitial] = useState<string | null>(text);
  if (initial !== null && initial !== text) setInitial(null);
  const changed = initial !== text;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 lg:flex-nowrap">
      <div aria-hidden={changed}>
        <Text tone="muted" size="sm">
          {text}
        </Text>
      </div>
      <p role="status" className="sr-only">
        {changed && text}
      </p>
      {children}
    </div>
  );
}

/** Filter, counts and rows of one source (SRC-28 to SRC-39). */
export function SourceItemsCard(props: SourceItemsCardProps) {
  const card = useRef<HTMLDivElement>(null);
  const focused = useRef<HTMLElement | null>(null);
  const pageTo = useRef<string | null>(null);
  useEffect(() => {
    const track = ({ target }: FocusEvent) => {
      focused.current =
        target instanceof HTMLElement && card.current?.contains(target) ? target : null;
    };
    document.addEventListener("focusin", track);
    return () => document.removeEventListener("focusin", track);
  }, []);
  useLayoutEffect(() => {
    if (pageTo.current !== null) {
      const target = document.getElementById(sourceItemRowId(pageTo.current));
      pageTo.current = null;
      if (target) {
        target.focus();
        return;
      }
    }
    if (
      focused.current &&
      !focused.current.isConnected &&
      document.activeElement === document.body
    ) {
      const fallback =
        card.current?.querySelector("input") ?? document.getElementById(SOURCE_ITEMS_HEADING);
      fallback?.focus();
    }
  });

  return (
    <div ref={card}>
      <Card>
        <Heading id={SOURCE_ITEMS_HEADING}>{m.title}</Heading>
        {props.kind === "unsupported" ? (
          <Text tone="muted">{m.unsupported}</Text>
        ) : (
          <>
            <ListControls {...props} />
            <MatchCount text={matchText(props.rows, props.text, props.state)}>
              {props.onSelect && (
                <Button id={SELECT_ITEMS_BUTTON} className="lg:shrink-0" onClick={props.onSelect}>
                  <span>
                    {messages.selectItems.title}{" "}
                    {props.selected ? (
                      // A narrow window has no room for it beside the count.
                      <span className="sr-only lg:not-sr-only">
                        {m.selectCount(props.selected)}
                      </span>
                    ) : null}
                  </span>
                </Button>
              )}
            </MatchCount>
            {props.rows.length > 0 && (
              <List>
                {props.rows.slice(0, props.limit).map((row) => {
                  const { item } = row;
                  const title = headline(item);
                  if (title === null) return null;
                  const word = vocabContent(item);
                  return (
                    <ListRowButton
                      key={item.itemId}
                      id={sourceItemRowId(item.itemId)}
                      content
                      title={title}
                      {...(word && {
                        titleLang: word.language,
                        description: (
                          <span lang={word.translationLanguage}>{word.translation}</span>
                        ),
                      })}
                      detail={rowDetail(row)}
                      onSelect={() => props.onOpen(item)}
                    />
                  );
                })}
              </List>
            )}
            {props.rows.length > props.limit && (
              <Button
                onClick={() => {
                  pageTo.current = props.rows[props.limit]?.item.itemId ?? null;
                  props.onMore();
                }}
              >
                {messages.search.showMore}
              </Button>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
