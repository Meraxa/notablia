import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { type Destination, Navigation } from "@/components/navigation";
import { MoveFocus } from "@/components/screen";
import { CreateTokenFlow } from "@/create-token-flow";
import { LearnLesson } from "@/learn-lesson";
import { LearnSession } from "@/learn-session";
import { type AccessToken, revokeAccessToken } from "@/lib/access-tokens";
import type { User } from "@/lib/auth";
import { COMMON_FEEDS } from "@/lib/catalog";
import {
  acceptUpdate,
  loadChanges,
  putOff,
  type SourceChanges,
  startOverByDefault,
} from "@/lib/changes";
import { useSavesData } from "@/lib/connection";
import type { WaitingSourceRow } from "@/lib/db";
import { syncSources } from "@/lib/downloads";
import { saveFile, sourceFile } from "@/lib/export";
import { syncMedia } from "@/lib/media";
import { useScreens } from "@/lib/navigation";
import { useOnline } from "@/lib/online";
import { progressFile } from "@/lib/progress";
import { saveSetting } from "@/lib/settings";
import {
  addWaitingSource,
  type PauseLength,
  type PreviewFailure,
  pauseUntil,
  previewFile,
  previewSource,
  putOffNewSources,
  removeHostedSource,
  removeSubscription,
  setAutoUpdate,
  setPause,
  subscribe,
} from "@/lib/sources";
import type { StartSource } from "@/lib/start";
import { loadAccount, saveBeforeSignOut, syncLine } from "@/lib/sync";
import { useAccessTokens } from "@/lib/use-access-tokens";
import {
  useLoaded,
  useProblem,
  useSettings,
  useStartData,
  useSyncActivity,
  useUnsavedReviews,
} from "@/lib/use-device-data";
import { useSourceSounds } from "@/lib/use-source-sounds";
import { messages } from "@/messages/en";
import { Account } from "@/screens/account";
import { AddSource } from "@/screens/add-source";
import { Changes, type ChangesState } from "@/screens/changes";
import { FirstLoad } from "@/screens/first-load";
import { Preview, type PreviewState } from "@/screens/preview";
import { SourceScreen } from "@/screens/source";
import { Sources } from "@/screens/sources";
import { Today } from "@/screens/today";
import { Updates } from "@/screens/updates";
import { INITIAL_SEARCH, type SearchState, SearchTab } from "@/search-tab";
import { StatisticsTab } from "@/statistics-tab";

/** A destination's own screen, or a screen opened from it. */
type ScreenName =
  | "destination"
  | "add"
  | "preview"
  | "new-source"
  | "session"
  | "lesson"
  | "source"
  | "updates"
  | "changes"
  | "create-token";

type SignedInAppProps = {
  user: User;
  onSignOut: () => void;
  /** Opens the browser's install dialog; null without an offer (APP-2). */
  onInstall: (() => void) | null;
};

/** The message for a failed preview (SRC-12 to SRC-19), with the reason where there is one. */
function failureMessage(failure: PreviewFailure): string {
  const text = messages.addSource.errors[failure.error];
  return "detail" in failure ? `${text} ${failure.detail}` : text;
}

/**
 * The signed-in app: the destinations Today, Search, Sources, Statistics and
 * Account (ACC-6) in the tab bar or rail, adding a source from Today or Sources (SRC-6 to
 * SRC-11), and full-screen sessions from Today (SCH-9). Ending a session goes
 * back through the browser's history, like **Back**.
 */
export function SignedInApp({ user, onSignOut, onInstall }: SignedInAppProps) {
  const screens = useScreens<ScreenName>("destination");
  const [destination, setDestination] = useState<Destination>("today");
  // Once the user picked a destination, its screen takes focus like an opened one.
  const [navigated, setNavigated] = useState(false);
  // Keep going starts a new session in place of the done screen (SCH-18).
  const [round, setRound] = useState(0);
  // The lesson on screen (CRS-7); Next lesson replaces it in place (CRS-9).
  const [lesson, setLesson] = useState<{ feedId: string; itemId: string } | null>(null);
  // A device that hasn't loaded the account's data loads it first (SYNC-9).
  const loaded = useLoaded();
  // Sessions and lessons read their own data; Today is read again once they
  // end, and first once the account's data is there (DEV-19).
  const data = useStartData(
    user.id,
    !loaded || screens.screen === "session" || screens.screen === "lesson",
  );
  const settings = useSettings();
  const unsaved = useUnsavedReviews();
  const online = useOnline();
  const activity = useSyncActivity();
  const problem = useProblem(unsaved.waiting, online);
  const [firstLoad, setFirstLoad] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const load = useCallback(() => {
    setLoadFailed(false);
    loadAccount().catch(() => setLoadFailed(true));
  }, []);
  useEffect(() => {
    if (loaded !== false) return;
    setFirstLoad(true);
    load();
  }, [loaded, load]);
  // Sounds follow once Today is there, so they don't hold it up (MEDIA-10),
  // and the rest of them back on Wi-Fi (MEDIA-14).
  const savesData = useSavesData();
  const started = data !== undefined;
  useEffect(() => {
    if (started && !savesData) void syncMedia();
  }, [started, savesData]);
  // Kept while the user moves between destinations, until the app closes (SEARCH-15).
  const [searchState, setSearchState] = useState<SearchState>(INITIAL_SEARCH);

  const [url, setUrl] = useState("");
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [checkingFile, setCheckingFile] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewState>({ kind: "loading" });
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  // A preview that arrives after the user left its screen is dropped.
  const request = useRef(0);
  // The source screen (SRC-20 to SRC-25): which source, a change on its way, why one failed.
  const [sourceId, setSourceId] = useState<string | null>(null);
  const sounds = useSourceSounds(screens.screen === "source" ? sourceId : null);
  const [changing, setChanging] = useState(false);
  const [changeError, setChangeError] = useState<string | null>(null);
  const [sourcesNotice, setSourcesNotice] = useState<string | null>(null);
  // The preview of a new source from an agent (HOST-20, HOST-21): which one, and whether it is being discarded.
  const [waitingId, setWaitingId] = useState<string | null>(null);
  const [discarding, setDiscarding] = useState(false);
  // Exporting a source from a file (HOST-11).
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  // The access tokens, read each time the Account screen opens (MCP-8).
  const tokens = useAccessTokens(
    destination === "account" && screens.screen === "destination",
    online,
  );
  const [tokensNotice, setTokensNotice] = useState<string | null>(null);

  function openCreateToken() {
    setTokensNotice(null);
    screens.open("create-token");
  }

  /** Revokes a token the user confirmed, says so, and reads the tokens again (MCP-7). */
  async function revokeToken(token: AccessToken) {
    setTokensNotice(null);
    let revoked = true;
    try {
      await revokeAccessToken(token.id);
    } catch {
      revoked = false;
    }
    const read = await tokens.reload();
    if (revoked) setTokensNotice(messages.accessTokens.revoked(token.name));
    // When the tokens can't be read either, the card already says notablia can't be reached.
    else if (read !== "failed") setTokensNotice(messages.accessTokens.failed);
  }

  /** Opens a lesson full-screen, from Today, a course's screen or Search (CRS-7). */
  function openLesson(feedId: string, itemId: string) {
    setLesson({ feedId, itemId });
    screens.open("lesson");
  }

  function openSource(feedId: string) {
    setSourceId(feedId);
    setChangeError(null);
    setExportError(null);
    setSourcesNotice(null);
    screens.open("source");
  }

  /**
   * Sends a change of a source to the account, then reads the subscriptions,
   * so the device shows it at once (DEV-5). Resolves to whether it succeeded.
   */
  async function changeSource(change: () => Promise<void>): Promise<boolean> {
    setChanging(true);
    setChangeError(null);
    try {
      await change();
    } catch {
      setChangeError(messages.source.failed);
      setChanging(false);
      return false;
    }
    await syncSources().catch(() => {
      // The next start, visit or "online" event reads them.
    });
    setChanging(false);
    return true;
  }

  // Updates (UPD-12, UPD-19 to UPD-22): which one is on its way, what just
  // happened, and the changes view of one source.
  const [updating, setUpdating] = useState<string | null>(null);
  const [updatesNotice, setUpdatesNotice] = useState<string | null>(null);
  const [changesFor, setChangesFor] = useState<string | null>(null);
  const [changesState, setChangesState] = useState<ChangesState>({ kind: "loading" });
  const [startOver, setStartOver] = useState<ReadonlySet<string>>(new Set());
  const [changesError, setChangesError] = useState<string | null>(null);

  function titleOf(feedId: string): string {
    return data?.sources.find((source) => source.feedId === feedId)?.title ?? "";
  }

  function openUpdates() {
    setUpdatesNotice(null);
    screens.open("updates");
  }

  async function openChanges(feedId: string) {
    const id = ++request.current;
    setChangesFor(feedId);
    setChangesError(null);
    screens.open("changes");
    if (!navigator.onLine) {
      setChangesState({ kind: "offline" });
      return;
    }
    setChangesState({ kind: "loading" });
    try {
      const changes = await loadChanges(feedId);
      if (id !== request.current) return;
      if (!changes) {
        screens.back();
        return;
      }
      setStartOver(startOverByDefault(changes));
      setChangesState({ kind: "ready", changes });
    } catch {
      if (id === request.current) setChangesState({ kind: "failed" });
    }
  }

  /**
   * Accepts a source's update, starting over the items in `chosen`, or its
   * big changes without the changes view (UPD-10, UPD-12). Says so with a
   * notice; resolves to whether it went through.
   */
  async function update(
    feedId: string,
    changes?: SourceChanges,
    chosen?: ReadonlySet<string>,
  ): Promise<boolean> {
    try {
      const loaded = changes ?? (await loadChanges(feedId));
      if (loaded) await acceptUpdate(loaded, chosen ?? startOverByDefault(loaded));
      setUpdatesNotice(messages.updates.upToDate(titleOf(feedId)));
      return true;
    } catch {
      setUpdatesNotice(messages.updates.failed);
      return false;
    }
  }

  async function updateOne(feedId: string) {
    setUpdating(feedId);
    await update(feedId);
    setUpdating(null);
  }

  async function updateAll() {
    setUpdating("all");
    const waiting = (data?.sources ?? []).filter((source) => source.update);
    let done = true;
    for (const source of waiting) done = (await update(source.feedId)) && done;
    if (done && waiting.length > 1) setUpdatesNotice(null);
    setUpdating(null);
  }

  async function updateFromChanges() {
    if (changesState.kind !== "ready" || !changesFor) return;
    setUpdating(changesFor);
    setChangesError(null);
    const done = await update(changesFor, changesState.changes, startOver);
    setUpdating(null);
    if (done) screens.back();
    else setChangesError(messages.updates.failed);
  }

  /**
   * Opens the preview of a new source from an agent, and reads the
   * subscriptions, so it shows the newest version (HOST-20).
   */
  function openWaiting(feedId: string) {
    setWaitingId(feedId);
    setAddError(null);
    setSourcesNotice(null);
    screens.open("new-source");
    if (navigator.onLine) {
      syncSources().catch(() => {
        // The preview shows what the device has; Add accepts exactly that.
      });
    }
  }

  /** Review on Today's line: the one new source's preview, or Sources for several (HOST-19). */
  function reviewNew(feedId: string | null) {
    if (feedId) openWaiting(feedId);
    else select("sources");
  }

  /**
   * Adds the new source in the version its preview shows, then reads the
   * subscriptions and returns to Sources, where it is listed (HOST-20). If
   * another device added or discarded it meanwhile, the read shows that.
   */
  async function addWaiting(source: WaitingSourceRow) {
    setAdding(true);
    setAddError(null);
    try {
      await addWaitingSource(source.feedId, source.versionId);
    } catch {
      setAdding(false);
      setAddError(messages.addSource.errors.failed);
      return;
    }
    await syncSources().catch(() => {
      // The next start or "online" event downloads it.
    });
    setAdding(false);
    select("sources");
  }

  /** Discards the new source for good, then returns to Sources with a notice (HOST-21). */
  async function discardWaiting(source: WaitingSourceRow) {
    setDiscarding(true);
    setAddError(null);
    try {
      await removeHostedSource(source.feedId);
    } catch {
      setDiscarding(false);
      setAddError(messages.addSource.errors.failed);
      return;
    }
    await syncSources().catch(() => {
      // The next start, visit or "online" event drops it.
    });
    setDiscarding(false);
    select("sources");
    setSourcesNotice(messages.sources.discarded(source.title));
  }

  async function removeSource(source: StartSource) {
    // A hosted source is removed for good (HOST-13).
    const remove = source.url === null ? removeHostedSource : removeSubscription;
    if (!(await changeSource(() => remove(source.feedId)))) return;
    setSourcesNotice(messages.sources.removed(source.title));
    screens.back();
  }

  /**
   * Sends a newer file as a source's new version (HOST-7), then reads the
   * subscriptions. A file that changes nothing learned is accepted at once
   * (HOST-8); any other opens the changes view of its update.
   */
  async function updateFromFile(source: StartSource, file: File) {
    const id = ++request.current;
    setChanging(true);
    setChangeError(null);
    setUpdatesNotice(null);
    const result = await previewFile(file, source.feedId);
    if (result.ok) {
      await syncSources().catch(() => {
        // The next start, visit or "online" event reads them.
      });
    }
    setChanging(false);
    if (id !== request.current) return;
    if (!result.ok) {
      setChangeError(
        result.error === "not-a-feed" ? messages.addSource.fileNotAFeed : failureMessage(result),
      );
    } else if (result.preview.accepted) {
      setUpdatesNotice(messages.updates.upToDate(source.title));
    } else {
      void openChanges(source.feedId);
    }
  }

  /** Saves a source's accepted copy as a file (HOST-11). */
  async function exportSource(source: StartSource) {
    setExporting(true);
    setExportError(null);
    try {
      saveFile(await sourceFile(source.feedId, source.versionId));
    } catch {
      setExportError(messages.source.failed);
    }
    setExporting(false);
  }

  function leave() {
    request.current++;
    setChecking(false);
    setCheckingFile(false);
    screens.back();
  }

  /** Sends a file the user chose and opens its preview (HOST-2). */
  async function checkFile(file: File) {
    const id = ++request.current;
    setCheckingFile(true);
    setFileError(null);
    const result = await previewFile(file);
    if (id !== request.current) return;
    setCheckingFile(false);
    if (!result.ok) {
      setFileError(
        result.error === "not-a-feed" ? messages.addSource.fileNotAFeed : failureMessage(result),
      );
      return;
    }
    setPreview({ kind: "ready", preview: result.preview, origin: file.name });
    setAddError(null);
    screens.open("preview");
  }

  /** Opens the preview of a feed from the catalog at once, without the feed address (CF-5). */
  async function openFeed(feedUrl: string) {
    const id = ++request.current;
    setAddError(null);
    screens.open("preview");
    if (!navigator.onLine) {
      setPreview({ kind: "failed", message: messages.addSource.offline });
      return;
    }
    setPreview({ kind: "loading" });
    const result = await previewSource(feedUrl);
    if (id !== request.current) return;
    setPreview(
      result.ok
        ? { kind: "ready", preview: result.preview }
        : { kind: "failed", message: failureMessage(result) },
    );
  }

  async function check() {
    if (!url.trim()) {
      setCheckError(messages.addSource.errors["invalid-url"]);
      return;
    }
    const id = ++request.current;
    setChecking(true);
    setCheckError(null);
    const result = await previewSource(url);
    if (id !== request.current) return;
    setChecking(false);
    if (!result.ok) {
      setCheckError(failureMessage(result));
      return;
    }
    setPreview({ kind: "ready", preview: result.preview });
    setAddError(null);
    screens.open("preview");
  }

  async function add() {
    if (preview.kind !== "ready") return;
    setAdding(true);
    setAddError(null);
    try {
      await subscribe(preview.preview);
    } catch {
      setAdding(false);
      setAddError(messages.addSource.errors.failed);
      return;
    }
    // The source is listed once its items are on the device (SRC-9, DEV-5).
    await syncSources().catch(() => {
      // The next start or "online" event downloads it.
    });
    setAdding(false);
    setUrl("");
    screens.home();
  }

  // Selecting a destination leaves a screen opened from one, such as Add a source.
  function select(next: Destination) {
    request.current++;
    setChecking(false);
    setCheckingFile(false);
    setSourcesNotice(null);
    setUpdatesNotice(null);
    setTokensNotice(null);
    screens.home();
    setDestination(next);
    setNavigated(true);
  }

  function openAdd() {
    setCheckError(null);
    setFileError(null);
    screens.open("add");
  }

  if (loaded === undefined) return null;
  // The first load has no tab bar (SYNC-9, SYNC-10).
  if (!loaded || (firstLoad && !data)) {
    return <FirstLoad failed={loadFailed} onTryAgain={load} />;
  }

  // Sessions and lessons run full-screen, without the tab bar or the rail (CRS-7).
  return (
    <MoveFocus.Provider value={screens.moved || navigated}>
      {screens.screen === "lesson" && lesson ? (
        <LearnLesson
          key={`${lesson.feedId}/${lesson.itemId}`}
          feedId={lesson.feedId}
          itemId={lesson.itemId}
          onLeave={screens.back}
          onNext={(itemId) => setLesson({ feedId: lesson.feedId, itemId })}
        />
      ) : screens.screen === "session" ? (
        <LearnSession
          key={round}
          account={user.id}
          onLeave={screens.back}
          onKeepGoing={() => setRound(round + 1)}
        />
      ) : (
        <Navigation
          current={destination}
          onSelect={select}
          sourcesMarked={
            (data?.sources.some((source) => source.update !== null) ?? false) ||
            (data?.waiting.length ?? 0) > 0
          }
        >
          {current()}
        </Navigation>
      )}
    </MoveFocus.Provider>
  );

  function current(): ReactNode {
    switch (screens.screen) {
      case "add":
        return (
          <AddSource
            url={url}
            onUrlChange={setUrl}
            onCheck={() => void check()}
            onBack={leave}
            checking={checking}
            error={checkError}
            offline={!online}
            catalog={COMMON_FEEDS}
            subscribed={new Set(data?.sources.flatMap((source) => source.url ?? []))}
            onOpenFeed={(feedUrl) => void openFeed(feedUrl)}
            onFile={(file) => void checkFile(file)}
            checkingFile={checkingFile}
            fileError={fileError}
          />
        );
      case "source": {
        const source = data?.sources.find((candidate) => candidate.feedId === sourceId);
        // A source removed on another device leaves its screen with the next read (SRC-25).
        if (!source) return destinationScreen();
        return (
          <SourceScreen
            source={source}
            now={new Date()}
            offline={!online}
            busy={changing || exporting || updating !== null}
            error={changeError}
            onBack={screens.back}
            sounds={sounds}
            onShowChanges={() => void openChanges(source.feedId)}
            onUpdate={() => void updateOne(source.feedId)}
            notice={updatesNotice}
            onAutoUpdateChange={(on) => void changeSource(() => setAutoUpdate(source.feedId, on))}
            onPause={(length: PauseLength) =>
              void changeSource(() => setPause(source.feedId, pauseUntil(length, new Date())))
            }
            onResume={() => void changeSource(() => setPause(source.feedId, null))}
            onRemove={() => void removeSource(source)}
            course={data?.courses.find((course) => course.feedId === source.feedId)}
            onOpenLesson={(itemId) => openLesson(source.feedId, itemId)}
            onUpdateFromFile={(file) => void updateFromFile(source, file)}
            onExport={() => void exportSource(source)}
            exporting={exporting}
            exportError={exportError}
            onClearExportError={() => setExportError(null)}
          />
        );
      }
      case "updates":
        return (
          <Updates
            sources={(data?.sources ?? []).filter((source) => source.update !== null)}
            offline={!online}
            updating={updating}
            notice={updatesNotice}
            onBack={screens.back}
            onShowChanges={(feedId) => void openChanges(feedId)}
            onUpdate={(feedId) => void updateOne(feedId)}
            onUpdateAll={() => void updateAll()}
            onBackToToday={screens.home}
          />
        );
      case "changes":
        return (
          <Changes
            title={changesFor ? titleOf(changesFor) : ""}
            state={changesState}
            startOver={startOver}
            onStartOverChange={(itemId, on) => {
              const next = new Set(startOver);
              if (on) next.add(itemId);
              else next.delete(itemId);
              setStartOver(next);
            }}
            offline={!online}
            updating={updating !== null}
            error={changesError}
            onBack={screens.back}
            onUpdate={() => void updateFromChanges()}
          />
        );
      case "create-token":
        return <CreateTokenFlow online={online} onLeave={screens.back} />;
      case "preview":
        return (
          <Preview
            state={preview}
            adding={adding}
            error={addError}
            onAdd={() => void add()}
            onBack={leave}
          />
        );
      case "new-source": {
        const source = data?.waiting.find((candidate) => candidate.feedId === waitingId);
        // A source added or discarded on another device leaves its preview with the next read.
        if (!source) return destinationScreen();
        return (
          <Preview
            state={{
              kind: "ready",
              preview: { ...source, url: null, alreadySubscribed: false },
              origin: messages.preview.writtenByAgent(source.createdAt),
            }}
            adding={adding}
            discarding={discarding}
            error={addError}
            offline={!online}
            onAdd={() => void addWaiting(source)}
            onDiscard={() => void discardWaiting(source)}
            onBack={screens.back}
          />
        );
      }
      default:
        return destinationScreen();
    }
  }

  function destinationScreen(): ReactNode {
    if (destination === "account") {
      return (
        <Account
          email={user.email}
          unsavedReviews={unsaved.waiting + unsaved.setAside}
          sync={syncLine(unsaved, online, activity)}
          onSaveProgress={() => saveBeforeSignOut()}
          onSignOut={onSignOut}
          onInstall={onInstall}
          settings={settings}
          onSettingChange={(name, value) => void saveSetting(name, value)}
          offline={!online}
          onDownloadProgress={async () => saveFile(await progressFile())}
          tokens={tokens.state}
          tokensNotice={tokensNotice}
          now={new Date()}
          onCreateToken={openCreateToken}
          onRevokeToken={(token) => void revokeToken(token)}
        />
      );
    }
    if (destination === "search") {
      return (
        <SearchTab
          state={searchState}
          onStateChange={setSearchState}
          onOpenLesson={openLesson}
          onAddSource={openAdd}
        />
      );
    }
    if (destination === "statistics") return <StatisticsTab />;
    if (!data) return null;
    if (destination === "sources") {
      return (
        <Sources
          sources={data.sources}
          waiting={data.waiting}
          notice={sourcesNotice}
          onOpenSource={openSource}
          onOpenWaiting={openWaiting}
          onAddSource={openAdd}
        />
      );
    }
    return (
      <Today
        data={data}
        problem={problem}
        onAddSource={openAdd}
        onLearn={() => {
          setRound(round + 1);
          screens.open("session");
        }}
        onReview={openUpdates}
        onLater={() => void putOff()}
        onReviewNew={reviewNew}
        onLaterNew={() => void putOffNewSources()}
        onOpenLesson={openLesson}
      />
    );
  }
}
