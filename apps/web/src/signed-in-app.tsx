import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { AccountMenu } from "@/components/account-menu";
import { MoveFocus } from "@/components/screen";
import { useSignOut } from "@/components/sign-out-warning";
import { BAR_SECTIONS, type BarSection, TopBar } from "@/components/top-bar";
import { Panel } from "@/components/ui/panel";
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
import { usePicture } from "@/lib/pictures";
import { progressFile } from "@/lib/progress";
import { useSectionInView } from "@/lib/section-in-view";
import type { Selection } from "@/lib/selection";
import type { SourceSessionRequest } from "@/lib/session";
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
import { startSourceOver } from "@/lib/start-over";
import { loadAccount, saveBeforeSignOut, syncAfterAnswer, syncLine } from "@/lib/sync";
import { useAccessTokens } from "@/lib/use-access-tokens";
import {
  useLoaded,
  useProblem,
  useSettings,
  useStartData,
  useStatistics,
  useSyncActivity,
  useUnsavedReviews,
} from "@/lib/use-device-data";
import { useSourceFiles } from "@/lib/use-source-files";
import { messages } from "@/messages/en";
import { AddSource } from "@/screens/add-source";
import { Agents } from "@/screens/agents";
import { Changes, type ChangesState } from "@/screens/changes";
import { FirstLoad } from "@/screens/first-load";
import { Home } from "@/screens/home";
import { Preview, type PreviewState } from "@/screens/preview";
import { Settings } from "@/screens/settings";
import { Updates } from "@/screens/updates";
import { INITIAL_SEARCH, SearchInBar, type SearchState } from "@/search-in-bar";
import { SourceInPanel } from "@/source-in-panel";

/** The home page alone, what the panel over it shows (HOME-4), or what fills the window. */
type ScreenName =
  | "home"
  | "add"
  | "preview"
  | "new-source"
  | "session"
  | "lesson"
  | "source"
  | "source-item"
  | "source-select"
  | "updates"
  | "changes"
  | "create-token"
  | "settings"
  | "agents";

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

/** What fills the window instead of opening over the page (CRS-7). */
const FULL: ReadonlySet<ScreenName> = new Set(["session", "lesson"]);

/** What a source's panel shows instead of the source (SRC-36, SRC-41). */
const SHOWING: Partial<Record<ScreenName, "item" | "select">> = {
  "source-item": "item",
  "source-select": "select",
};

/**
 * The signed-in app (ACC-6, docs/architecture/home.md): the home page under
 * its bar, the panel over it for everything that opens from it, and sessions
 * and lessons, which fill the window. Closing any of them goes back through
 * the browser's history, like **Back** (HOME-5).
 */
export function SignedInApp({ user, onSignOut, onInstall }: SignedInAppProps) {
  // A preview that arrives after the user left its screen is dropped.
  const request = useRef(0);
  const [sessionRequest, setSessionRequest] = useState<SourceSessionRequest>();
  const screens = useScreens<ScreenName>("home", () => {
    dropRequest();
    setSessionRequest(undefined);
  });
  const full = FULL.has(screens.screen);
  // Keep going starts a new session in place of the done screen (SCH-18).
  const [round, setRound] = useState(0);
  // The lesson on screen (CRS-7); Next lesson replaces it in place (CRS-9).
  const [lesson, setLesson] = useState<{ feedId: string; itemId: string } | null>(null);
  // A device that hasn't loaded the account's data loads it first (SYNC-9).
  const loaded = useLoaded();
  // Sessions and lessons read their own data; the page is read again once they
  // end, and first once the account's data is there (DEV-19).
  const { data, fresh } = useStartData(user.id, !loaded || full);
  const settings = useSettings();
  const unsaved = useUnsavedReviews();
  const online = useOnline();
  const activity = useSyncActivity();
  const problem = useProblem(unsaved.waiting, online);
  const leaving = useSignOut({
    unsavedReviews: unsaved.waiting + unsaved.setAside,
    onSaveProgress: () => saveBeforeSignOut(),
    onSignOut,
  });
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
  // The next lesson's picture follows once it is on the device (CRS-14).
  const picture = usePicture((!full && data?.course?.next?.picture) || null) ?? null;
  // Below the fold, and read once everything above it shows (HOME-16).
  const statistics = useStatistics(fresh && !full, screens.depth > 0);
  const sections: readonly BarSection[] = !data?.sources.length
    ? []
    : statistics
      ? BAR_SECTIONS
      : BAR_SECTIONS.filter((section) => section !== "progress");
  const [inView, markSection] = useSectionInView(sections.length > 0 ? sections : BAR_SECTIONS);
  // Kept while Search is closed, until the app closes (SEARCH-15).
  const search = useRef<SearchState>(INITIAL_SEARCH);
  const [searching, setSearching] = useState(false);
  // Kept while the panel is closed, until the app closes or the user signs out (SRC-43).
  const selections = useRef(new Map<string, Selection>());

  const [url, setUrl] = useState("");
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [checkingFile, setCheckingFile] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewState>({ kind: "loading" });
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  // The source panel (SRC-20 to SRC-25): which source, a change on its way, why one failed.
  const [sourceId, setSourceId] = useState<string | null>(null);
  const files = useSourceFiles(screens.screen === "source" ? sourceId : null);
  const [changing, setChanging] = useState(false);
  const [changeError, setChangeError] = useState<string | null>(null);
  const [sourcesNotice, setSourcesNotice] = useState<string | null>(null);
  // The preview of a new source from an agent (HOST-20, HOST-21): which one, and whether it is being discarded.
  const [waitingId, setWaitingId] = useState<string | null>(null);
  const [discarding, setDiscarding] = useState(false);
  // Exporting a source from a file (HOST-11).
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  // The access tokens, read each time their panel opens (MCP-8).
  const tokens = useAccessTokens(screens.screen === "agents", online);
  const [tokensNotice, setTokensNotice] = useState<string | null>(null);

  /** Drops a check or preview on its way, and gives the next one its number. */
  function dropRequest(): number {
    setChecking(false);
    setCheckingFile(false);
    return ++request.current;
  }

  /** Opens a screen; what the last one said goes when it opens from the page. */
  function open(screen: ScreenName) {
    if (screens.depth === 0) {
      setSourcesNotice(null);
      setUpdatesNotice(null);
      setTokensNotice(null);
    }
    screens.open(screen);
  }

  function openCreateToken() {
    setTokensNotice(null);
    open("create-token");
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

  function nextRound(request?: SourceSessionRequest) {
    setSessionRequest(request);
    setRound((previous) => previous + 1);
  }

  function openSession(request?: SourceSessionRequest) {
    clearSaid();
    nextRound(request);
    open("session");
  }

  /** Opens a lesson, which fills the window, from the page, a course's panel or Search (CRS-7). */
  function openLesson(feedId: string, itemId: string) {
    clearSaid();
    setLesson({ feedId, itemId });
    setSearching(false);
    open("lesson");
  }

  /** The card or button that opened the panel leaves the page with the next read (HOME-6). */
  const openerGoes = useRef(false);
  function closeWithOpener() {
    openerGoes.current = true;
    screens.home();
  }

  function openSource(feedId: string) {
    setSourceId(feedId);
    clearSaid();
    open("source");
  }

  /** Drops what the source's panel said last: the next action starts, and has something newer to say. */
  function clearSaid() {
    setChangeError(null);
    setExportError(null);
    setUpdatesNotice(null);
  }

  /**
   * Starts over with a source (SRC-47), and says so or why it didn't work
   * (SRC-48). Resolves to whether it succeeded.
   */
  async function startOverWith({ feedId, title }: StartSource): Promise<boolean> {
    clearSaid();
    try {
      await startSourceOver(feedId, new Date());
    } catch {
      setChangeError(messages.session.markUnsaved);
      return false;
    }
    setUpdatesNotice(messages.startOver.source.done(title));
    syncAfterAnswer();
    return true;
  }

  /**
   * Sends a change of a source to the account, then reads the subscriptions,
   * so the device shows it at once (DEV-5). Resolves to whether it succeeded.
   */
  async function changeSource(change: () => Promise<void>): Promise<boolean> {
    setChanging(true);
    clearSaid();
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

  async function openChanges(feedId: string) {
    const id = dropRequest();
    setChangesFor(feedId);
    setChangesError(null);
    open("changes");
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
    clearSaid();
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
    const still = screens.still();
    setUpdating(changesFor);
    setChangesError(null);
    const done = await update(changesFor, changesState.changes, startOver);
    setUpdating(null);
    if (done && still()) screens.back();
    if (!done) setChangesError(messages.updates.failed);
  }

  /**
   * Opens the preview of a new source from an agent, and reads the
   * subscriptions, so it shows the newest version (HOST-20).
   */
  function openWaiting(feedId: string) {
    setWaitingId(feedId);
    setAddError(null);
    open("new-source");
    if (navigator.onLine) {
      syncSources().catch(() => {
        // The preview shows what the device has; Add accepts exactly that.
      });
    }
  }

  /**
   * Adds the new source in the version its preview shows, then reads the
   * subscriptions and closes the panel; the library lists it (HOST-20). If
   * another device added or discarded it meanwhile, the read shows that.
   */
  async function addWaiting(source: WaitingSourceRow) {
    const still = screens.still();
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
    if (still()) closeWithOpener();
  }

  /** Discards the new source for good, then closes the panel with a notice (HOST-21). */
  async function discardWaiting(source: WaitingSourceRow) {
    const still = screens.still();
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
    if (still()) closeWithOpener();
    setSourcesNotice(messages.sources.discarded(source.title));
  }

  async function removeSource(source: StartSource) {
    const still = screens.still();
    // A hosted source is removed for good (HOST-13).
    const remove = source.url === null ? removeHostedSource : removeSubscription;
    if (!(await changeSource(() => remove(source.feedId)))) return;
    setSourcesNotice(messages.sources.removed(source.title));
    if (still()) closeWithOpener();
  }

  /**
   * Sends a newer file as a source's new version (HOST-7), then reads the
   * subscriptions. A file that changes nothing learned is accepted at once
   * (HOST-8); any other opens the changes view of its update.
   */
  async function updateFromFile(source: StartSource, file: File) {
    const id = dropRequest();
    const still = screens.still();
    setChanging(true);
    clearSaid();
    const result = await previewFile(file, source.feedId);
    if (result.ok) {
      await syncSources().catch(() => {
        // The next start, visit or "online" event reads them.
      });
    }
    setChanging(false);
    if (id !== request.current || !still()) return;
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
    clearSaid();
    try {
      saveFile(await sourceFile(source.feedId, source.versionId));
    } catch {
      setExportError(messages.source.failed);
    }
    setExporting(false);
  }

  /** Sends a file the user chose and opens its preview (HOST-2). */
  async function checkFile(file: File) {
    const id = dropRequest();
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
    open("preview");
  }

  /** Opens the preview of a feed from the catalog at once, without the feed address (CF-5). */
  async function openFeed(feedUrl: string) {
    const id = dropRequest();
    setAddError(null);
    open("preview");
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
    const id = dropRequest();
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
    open("preview");
  }

  async function add() {
    if (preview.kind !== "ready") return;
    const still = screens.still();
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
    if (still()) screens.home();
  }

  /** A link in the bar (HOME-2): scrolls to the section, and its heading takes the focus. */
  function goTo(section: BarSection) {
    markSection(section);
    document.getElementById(section)?.scrollIntoView();
    document.getElementById(`${section}-title`)?.focus({ preventScroll: true });
  }

  function openAdd() {
    setCheckError(null);
    setFileError(null);
    open("add");
  }

  // A source removed, added or discarded on another device closes its panel
  // with the next read (SRC-25, HOST-20).
  const gone =
    data !== undefined &&
    (((screens.screen === "source" || SHOWING[screens.screen] !== undefined) &&
      !data.sources.some(({ feedId }) => feedId === sourceId)) ||
      (screens.screen === "new-source" &&
        !data.waiting.some(({ feedId }) => feedId === waitingId)));
  const { home } = screens;
  useEffect(() => {
    if (gone) home();
  }, [gone, home]);

  if (loaded === undefined) return null;
  // The first load comes before the page (SYNC-9, SYNC-10).
  if (!loaded || (firstLoad && !data)) {
    return (
      <main className="grid min-h-dvh content-center px-4 py-12">
        <FirstLoad failed={loadFailed} onTryAgain={load} />
      </main>
    );
  }

  // Sessions and lessons fill the window, without the bar (CRS-7).
  if (full) {
    return (
      <MoveFocus.Provider value={true}>
        <main className="grid min-h-dvh px-4 pb-8">
          {screens.screen === "lesson" && lesson ? (
            <LearnLesson
              key={`${lesson.feedId}/${lesson.itemId}`}
              feedId={lesson.feedId}
              itemId={lesson.itemId}
              onLeave={screens.back}
              onNext={(itemId) => setLesson({ feedId: lesson.feedId, itemId })}
            />
          ) : (
            <LearnSession
              key={round}
              account={user.id}
              request={sessionRequest}
              onLeave={sessionRequest ? screens.home : screens.back}
              onKeepGoing={nextRound}
            />
          )}
        </main>
        {leaving.warning}
      </MoveFocus.Provider>
    );
  }
  if (!data) return null;

  // Back stands before what opened from another content of the panel (HOME-4).
  const back = screens.depth > 1 ? screens.back : undefined;
  const panel = screens.depth > 0 ? panelContent() : null;

  return (
    <>
      <TopBar
        sections={sections}
        current={inView ?? "today"}
        onGoTo={goTo}
        onAdd={openAdd}
        search={
          <SearchInBar
            kept={search}
            open={searching}
            onOpenChange={setSearching}
            onOpenLesson={openLesson}
            onAddSource={openAdd}
          />
        }
        account={
          <AccountMenu
            email={user.email}
            sync={syncLine(unsaved, online, activity)}
            saving={leaving.saving}
            onSignOut={leaving.signOut}
            onInstall={onInstall}
            onSettings={() => open("settings")}
            onAgents={() => open("agents")}
          />
        }
      />
      <main>
        <MoveFocus.Provider value={screens.moved}>
          <Home
            data={data}
            statistics={statistics}
            now={new Date()}
            picture={picture}
            problem={problem}
            notice={sourcesNotice}
            covered={panel !== null || searching}
            onLearn={() => openSession()}
            onLearnSource={(source) => openSession({ source })}
            onOpenLesson={openLesson}
            onOpenSource={openSource}
            onAdd={openAdd}
            onReview={() => open("updates")}
            onLater={() => void putOff()}
            onOpenWaiting={openWaiting}
            onLaterNew={() => void putOffNewSources()}
            catalog={COMMON_FEEDS}
            onOpenFeed={(feedUrl) => void openFeed(feedUrl)}
            onConnectAgent={() => open("agents")}
          />
        </MoveFocus.Provider>
      </main>
      <Panel
        open={panel !== null}
        onClose={screens.home}
        returnFocus={(opener, section) => {
          const goes = openerGoes.current;
          openerGoes.current = false;
          if (opener && !goes) return opener;
          const headings = [section, "library", "today"].map((id) =>
            document.getElementById(`${id}-title`),
          );
          return headings.find((heading) => heading !== null) ?? null;
        }}
      >
        {panel}
      </Panel>
      {leaving.warning}
    </>
  );

  /** What the panel shows; null when it is about something that is gone. */
  function panelContent(): ReactNode {
    switch (screens.screen) {
      case "add":
        return (
          <AddSource
            url={url}
            onUrlChange={setUrl}
            onCheck={() => void check()}
            onBack={back}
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
      case "source":
      case "source-item":
      case "source-select": {
        const source = data?.sources.find((candidate) => candidate.feedId === sourceId);
        if (!source) return null;
        return (
          <SourceInPanel
            key={source.feedId}
            account={user.id}
            showing={SHOWING[screens.screen] ?? "source"}
            onOpenItem={() => {
              clearSaid();
              open("source-item");
            }}
            onOpenSelect={() => {
              clearSaid();
              open("source-select");
            }}
            onStartOver={() => startOverWith(source)}
            onBackToList={screens.back}
            selections={selections.current}
            source={source}
            now={new Date()}
            offline={!online}
            busy={changing || exporting || updating !== null}
            error={changeError}
            onBack={back}
            files={files}
            onLearn={(count) =>
              openSession({
                source,
                ...(count !== undefined && { extra: { kind: "offer", count } }),
              })
            }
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
            onBack={back}
            onShowChanges={(feedId) => void openChanges(feedId)}
            onUpdate={(feedId) => void updateOne(feedId)}
            onUpdateAll={() => void updateAll()}
            onClose={screens.home}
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
            onBack={back}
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
            onBack={screens.back}
            opened={screens.depth > 1}
          />
        );
      case "new-source": {
        const source = data?.waiting.find((candidate) => candidate.feedId === waitingId);
        if (!source) return null;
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
            opened={screens.depth > 1}
          />
        );
      }
      case "settings":
        return (
          <Settings
            settings={settings}
            onSettingChange={(name, value) => void saveSetting(name, value)}
            offline={!online}
            onDownloadProgress={async () => saveFile(await progressFile())}
          />
        );
      case "agents":
        return (
          <Agents
            tokens={tokens.state}
            notice={tokensNotice}
            now={new Date()}
            onCreateToken={openCreateToken}
            onRevokeToken={(token) => void revokeToken(token)}
          />
        );
      default:
        return null;
    }
  }
}
