import type { ItemStates } from "@notablia/scheduler";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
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
import type { BrowseRow, BrowseState } from "@/lib/source-items";
import { messages } from "@/messages/en";

export const SOURCE_ITEMS_HEADING = "source-items-heading";
export const sourceItemRowId = (id: string) => `source-item-${id}`;

const m = messages.sourceItems;
const STATES = ["all", "notStarted", "learning", "known"] as const;

type SourceItemsCardProps =
  | { kind: "unsupported" }
  | {
      kind: "list";
      text: string;
      state: BrowseState;
      counts: (ItemStates & { all: number }) | null;
      rows: readonly BrowseRow[];
      limit: number;
      onText: (text: string) => void;
      onState: (state: BrowseState) => void;
      onMore: () => void;
      onOpen: (item: ItemRow) => void;
    };

/** How many rows match, or what helps when none does (SRC-32). */
function matchText(rows: number, text: string, state: BrowseState): string {
  if (rows > 0) return messages.search.count(rows);
  if (state === "all") return m.none;
  return wordsOf(text).length > 0 ? m.noneInState : m.emptyState;
}

/**
 * The count above the rows (SRC-32). Its live region is empty until the count
 * changes: one that appears together with its text could be read out over the
 * heading or the row that takes the focus. From then on it speaks for the
 * visible text, so screen readers never find the count twice.
 */
function MatchCount({ text }: { text: string }) {
  const [initial, setInitial] = useState<string | null>(text);
  if (initial !== null && initial !== text) setInitial(null);
  const changed = initial !== text;
  return (
    <div>
      <div aria-hidden={changed}>
        <Text tone="muted" size="sm">
          {text}
        </Text>
      </div>
      <p role="status" className="sr-only">
        {changed && text}
      </p>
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

  const counts = props.kind === "list" ? props.counts : null;
  return (
    <div ref={card}>
      <Card>
        <Heading id={SOURCE_ITEMS_HEADING}>{m.title}</Heading>
        {props.kind === "unsupported" ? (
          <Text tone="muted">{m.unsupported}</Text>
        ) : (
          <>
            <TextField
              label={m.filter}
              value={props.text}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => props.onText(event.currentTarget.value)}
            />
            {counts && (
              <SegmentedControl
                label={m.state}
                options={STATES.map((value) => ({
                  value,
                  label: m.stateCount(m.states[value], counts[value]),
                }))}
                value={props.state}
                onValueChange={props.onState}
              />
            )}
            <MatchCount text={matchText(props.rows.length, props.text, props.state)} />
            {props.rows.length > 0 && (
              <List>
                {props.rows.slice(0, props.limit).map(({ item, state }) => {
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
                      detail={
                        state
                          ? m.states[state]
                          : item.policy === "resurface"
                            ? m.quote
                            : m.reference
                      }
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
