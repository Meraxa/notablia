import { useLiveQuery } from "dexie-react-hooks";
import {
  type ComponentProps,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ItemActions } from "@/components/item-actions";
import {
  SOURCE_ITEMS_HEADING,
  SourceItemsCard,
  sourceItemRowId,
} from "@/components/source-items-card";
import { filesOf, headline, shownContent } from "@/kinds";
import type { ItemRow } from "@/lib/db";
import { canStartOver, isMarked, lossOf, markItems, startItemsOver } from "@/lib/item-actions";
import { statusLines } from "@/lib/item-status-text";
import { usePicture } from "@/lib/pictures";
import {
  entryKey,
  type Progress,
  recordOpened,
  SEARCH_OPEN_DELAY,
  SEARCH_PAGE,
  statusOf,
} from "@/lib/search";
import { clipOf, usePlaying, useSoundPlayer } from "@/lib/sound";
import {
  type BrowseState,
  browsePlace,
  browseRows,
  filterSourceRows,
  listableItems,
  prepareSourceWords,
  readBrowseStatus,
  sourceItems,
} from "@/lib/source-items";
import { deviceTimeZone } from "@/lib/start";
import { syncAfterAnswer, syncEventsNow } from "@/lib/sync";
import { usePainted, useSourcePanel } from "@/lib/use-device-data";
import { SourceScreen } from "@/screens/source";
import { SourceItemScreen } from "@/screens/source-item";

const NO_ITEMS: readonly ItemRow[] = [];

type SourceInPanelProps = ComponentProps<typeof SourceScreen> & {
  account: string;
  showingItem: boolean;
  onOpenItem: () => void;
  onBackFromItem: () => void;
};

/** Keeps the list and its opener across the two panel contents (SRC-34, SRC-36). */
export function SourceInPanel({
  account,
  showingItem,
  onOpenItem,
  onBackFromItem,
  ...props
}: SourceInPanelProps) {
  const { source } = props;
  const { feedId, title } = source;
  const device = useSourcePanel(account, feedId);
  const learning = device?.learning;
  // The list waits until everything above it is painted (SRC-34).
  const started = usePainted(device !== undefined);
  const items = useMemo(
    () => (started && device ? sourceItems(feedId, device.items) : undefined),
    [started, device, feedId],
  );
  const progress = useMemo(
    () =>
      started && device
        ? { cards: new Map(device.cards.map((c) => [c.cardId, c])), marked: device.marked }
        : undefined,
    [started, device],
  );
  const listable = useMemo(() => listableItems(items ?? NO_ITEMS), [items]);
  const data = useMemo(
    () => (progress ? browseRows(listable.items, progress.cards, progress.marked) : null),
    [listable, progress],
  );
  const exposed = usePainted(data !== null && listable.items.length > 0);
  const browsable = listable.items.length > 0 || listable.unsupported;
  useLayoutEffect(() => {
    // The whole part went away with the control that had the focus (SRC-35).
    if (!browsable && document.activeElement === document.body) {
      document.querySelector<HTMLElement>("[role=dialog] h1")?.focus();
    }
  }, [browsable]);
  const identity = useMemo(() => ({ feedId, title }), [feedId, title]);
  useEffect(() => {
    if (exposed) prepareSourceWords(identity, listable.items);
  }, [exposed, identity, listable]);

  const [text, setText] = useState("");
  const [state, setState] = useState<BrowseState>("all");
  const [limit, setLimit] = useState(SEARCH_PAGE);
  const chosenState = data?.hasStates ? state : "all";
  useEffect(() => {
    if (data && !data.hasStates) setState("all");
  }, [data]);
  const matches = useMemo(
    () => (data ? filterSourceRows(data.rows, identity, text, chosenState) : []),
    [data, identity, text, chosenState],
  );
  const [itemId, setItemId] = useState<string | null>(null);
  const item = showingItem
    ? listable.items.find((candidate) => candidate.itemId === itemId)
    : undefined;
  const opener = useRef<Opener | null>(null);
  const historyTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (!showingItem || !item) clearTimeout(historyTimer.current);
    if (showingItem && items && !item) onBackFromItem();
  }, [showingItem, items, item, onBackFromItem]);
  useEffect(() => () => clearTimeout(historyTimer.current), []);

  function openItem(next: ItemRow) {
    const button = document.getElementById(sourceItemRowId(next.itemId));
    opener.current = { id: next.itemId, top: button?.closest("[role=dialog]")?.scrollTop ?? 0 };
    void recordOpened(next, new Date());
    setItemId(next.itemId);
    onOpenItem();
  }

  function step(next: ItemRow) {
    clearTimeout(historyTimer.current);
    historyTimer.current = setTimeout(() => void recordOpened(next, new Date()), SEARCH_OPEN_DELAY);
    setItemId(next.itemId);
  }

  if (item && items && progress) {
    const { number, total, previous, next } = browsePlace(item, matches);
    return (
      <OpenedSourceItem
        key={item.itemId}
        source={title}
        item={item}
        items={items}
        learned={progress}
        number={number}
        total={total}
        onPrevious={previous && (() => step(previous))}
        onNext={next && (() => step(next))}
        onBack={onBackFromItem}
      />
    );
  }
  return (
    <SourceWithItems
      {...props}
      opener={opener}
      learning={learning}
      loadingLearning={!learning}
      items={
        data && listable.items.length > 0 ? (
          <SourceItemsCard
            kind="list"
            text={text}
            state={chosenState}
            counts={data.hasStates ? { ...data.counts, all: data.rows.length } : null}
            rows={matches}
            limit={limit}
            onText={(value) => {
              setText(value);
              setLimit(SEARCH_PAGE);
            }}
            onState={(value) => {
              setState(value);
              setLimit(SEARCH_PAGE);
            }}
            onOpen={openItem}
            onMore={() => setLimit((previous) => previous + SEARCH_PAGE)}
          />
        ) : listable.unsupported ? (
          <SourceItemsCard kind="unsupported" />
        ) : null
      }
    />
  );
}

/** The row an item was opened from, and how far the panel was scrolled. */
type Opener = { id: string; top: number };

/** The source's screen, which opens at the row **Back** returns to (SRC-36). */
function SourceWithItems({
  opener,
  ...props
}: ComponentProps<typeof SourceScreen> & { opener: RefObject<Opener | null> }) {
  // Before the first paint, so neither the scroll position nor the focus jumps.
  useLayoutEffect(() => {
    const panel = document.querySelector<HTMLElement>("[role=dialog]");
    if (!panel || !opener.current) return;
    const { id, top } = opener.current;
    panel.scrollTop = top;
    const row = document.getElementById(sourceItemRowId(id));
    const focus = row ?? document.getElementById(SOURCE_ITEMS_HEADING) ?? panel.querySelector("h1");
    focus?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "nearest" });
  }, [opener]);
  return <SourceScreen {...props} />;
}

function OpenedSourceItem({
  source,
  item,
  items,
  learned,
  ...navigation
}: Omit<ComponentProps<typeof SourceItemScreen>, "title" | "detail"> & {
  source: string;
  item: ItemRow;
  items: readonly ItemRow[];
  learned: Pick<Progress, "cards" | "marked">;
}) {
  const now = new Date();
  const progress = useLiveQuery(
    () => readBrowseStatus(item, items, learned),
    [item, items, learned],
  );
  const play = useSoundPlayer(entryKey(item.feedId, item.itemId));
  const playing = usePlaying();
  const picture = usePicture(filesOf(item).pictures[0] ?? null);
  const line = headline(item);
  const content = shownContent(item);
  if (line === null || content === null) return null;
  const status = progress ? statusLines(statusOf(item, progress, now, deviceTimeZone()), item) : [];
  return (
    <SourceItemScreen
      {...navigation}
      title={source}
      detail={{
        headline: line,
        policy: item.policy as ComponentProps<typeof SourceItemScreen>["detail"]["policy"],
        content,
        status,
        url: item.url,
        actions: progress && item.policy === "memorize" && (
          <ItemActions
            status={status}
            marked={isMarked(item, progress)}
            onMark={async (kind) => {
              await markItems([item], kind, new Date());
              syncAfterAnswer();
            }}
            startOver={
              canStartOver(item, progress)
                ? {
                    loss: lossOf([item], progress),
                    onStartOver: async () => {
                      await startItemsOver([item], new Date());
                      void syncEventsNow();
                    },
                  }
                : null
            }
          />
        ),
        picture,
        onPlay: content.kind === "vocab" ? play(content.word) : null,
        clip: content.kind === "quote" ? clipOf(content.clip, play, playing) : null,
      }}
    />
  );
}
