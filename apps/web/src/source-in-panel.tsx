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
  SELECT_ITEMS_BUTTON,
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
import { NOTHING, type Selection } from "@/lib/selection";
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
import { canStartSourceOver, sourceLoss, startSourceOver } from "@/lib/start-over";
import { syncAfterAnswer, syncEventsNow } from "@/lib/sync";
import { usePainted, useSourcePanel } from "@/lib/use-device-data";
import { messages } from "@/messages/en";
import { SourceScreen } from "@/screens/source";
import { SourceItemScreen } from "@/screens/source-item";
import { SelectInPanel } from "@/select-in-panel";

const NO_ITEMS: readonly ItemRow[] = [];

type SourceInPanelProps = ComponentProps<typeof SourceScreen> & {
  account: string;
  /** The source itself, one of its items (SRC-36) or **Select items** (SRC-41). */
  showing: "source" | "item" | "select";
  onOpenItem: () => void;
  onOpenSelect: () => void;
  /** Back from an item or from selecting. */
  onBackToList: () => void;
  /** Each source's selected items, kept while the app is open (SRC-43). */
  selections: Map<string, Selection>;
};

/** Keeps the list and its opener across the panel contents (SRC-34, SRC-36, SRC-41). */
export function SourceInPanel({
  account,
  showing,
  onOpenItem,
  onOpenSelect,
  onBackToList,
  selections,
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
  const toMemorize = useMemo(() => data?.rows.filter(({ state }) => state !== null) ?? [], [data]);
  const selectable = useMemo(() => matches.filter(({ state }) => state !== null), [matches]);
  const [selected, setSelected] = useState(selections.get(feedId) ?? NOTHING);
  function select(next: Selection) {
    selections.set(feedId, next);
    setSelected(next);
  }
  // Known with the panel's first content, so its buttons don't move later (SRC-47).
  const finished = props.course?.finished ?? 0;
  const startable = useMemo(() => {
    if (!device) return null;
    const own = device.items.filter((candidate) => candidate.feedId === feedId);
    const learned = {
      cards: new Map(device.cards.map((card) => [card.cardId, card])),
      marked: device.marked,
    };
    if (!canStartSourceOver(own, learned, finished)) return null;
    return () => sourceLoss(own, learned, finished);
  }, [device, feedId, finished]);
  const [startOver, setStartOver] = useState<"busy" | "done" | "failed" | null>(null);
  async function startAll() {
    setStartOver("busy");
    try {
      await startSourceOver(feedId, new Date());
      toTop.current = true;
      setStartOver("done");
      void syncEventsNow();
    } catch {
      setStartOver("failed");
    }
  }
  // The panel shows its top, where a course now starts (SRC-48), unless the
  // user has gone on to something else meanwhile.
  const toTop = useRef(false);
  useEffect(() => {
    if (startOver !== "done" || !toTop.current) return;
    toTop.current = false;
    if (showing !== "source") return;
    const panel = document.querySelector<HTMLElement>("[role=dialog]");
    if (panel) panel.scrollTop = 0;
    panel?.querySelector<HTMLElement>("h1")?.focus();
  }, [startOver, showing]);
  // Items the source no longer holds to memorize have dropped out (SRC-43).
  const selectedCount = useMemo(
    () =>
      selected.size === 0
        ? 0
        : toMemorize.filter(({ item: { itemId } }) => selected.has(itemId)).length,
    [selected, toMemorize],
  );
  const [itemId, setItemId] = useState<string | null>(null);
  const item =
    showing === "item"
      ? listable.items.find((candidate) => candidate.itemId === itemId)
      : undefined;
  const opener = useRef<Opener | null>(null);
  const historyTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (!item) clearTimeout(historyTimer.current);
    if (showing === "item" && items && !item) onBackToList();
    if (showing === "select" && data && !data.hasStates) onBackToList();
  }, [showing, items, item, data, onBackToList]);
  useEffect(() => () => clearTimeout(historyTimer.current), []);

  /** Remembers what opens other content, for **Back** to return to. */
  function leaveFrom(id: string) {
    const button = document.getElementById(id);
    opener.current = { id, top: button?.closest("[role=dialog]")?.scrollTop ?? 0 };
  }

  function openItem(next: ItemRow) {
    leaveFrom(sourceItemRowId(next.itemId));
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
        onBack={onBackToList}
      />
    );
  }
  const controls = {
    text,
    limit,
    onText: (value: string) => {
      setText(value);
      setLimit(SEARCH_PAGE);
    },
    onState: (value: BrowseState) => {
      setState(value);
      setLimit(SEARCH_PAGE);
    },
    onMore: () => setLimit((previous) => previous + SEARCH_PAGE),
  };
  if (showing === "select" && data?.hasStates && progress) {
    return (
      <SelectInPanel
        {...controls}
        source={title}
        state={chosenState}
        counts={{ ...data.counts, neverAsked: data.neverAsked, all: data.memorized }}
        rows={toMemorize}
        matches={selectable}
        learned={progress}
        selected={selected}
        onSelect={select}
        onBack={onBackToList}
      />
    );
  }
  return (
    <SourceWithItems
      {...props}
      notice={startOver === "done" ? messages.startOver.source.done(title) : props.notice}
      error={startOver === "failed" ? messages.session.markUnsaved : props.error}
      startOver={
        startable || startOver === "busy"
          ? {
              loss: startable ?? (() => ({ schedules: 0, lessons: 0, marks: 0 })),
              onStartOver: () => void startAll(),
              busy: startOver === "busy",
            }
          : null
      }
      opener={opener}
      learning={learning}
      loadingLearning={!learning}
      items={
        data && listable.items.length > 0 ? (
          <SourceItemsCard
            {...controls}
            kind="list"
            state={chosenState}
            counts={
              data.hasStates
                ? { ...data.counts, neverAsked: data.neverAsked, all: data.rows.length }
                : null
            }
            rows={matches}
            onOpen={openItem}
            selected={selectedCount}
            onSelect={
              data.hasStates
                ? () => {
                    leaveFrom(SELECT_ITEMS_BUTTON);
                    onOpenSelect();
                  }
                : undefined
            }
          />
        ) : listable.unsupported ? (
          <SourceItemsCard kind="unsupported" />
        ) : null
      }
    />
  );
}

/** The row or button that opened other content, and how far the panel was scrolled. */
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
    const row = document.getElementById(id);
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
