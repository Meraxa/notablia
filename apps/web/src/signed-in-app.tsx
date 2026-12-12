import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { type Destination, Navigation } from "@/components/navigation";
import { MoveFocus } from "@/components/screen";
import { LearnSession } from "@/learn-session";
import type { User } from "@/lib/auth";
import { syncSources } from "@/lib/downloads";
import { useScreens } from "@/lib/navigation";
import { useOnline } from "@/lib/online";
import { saveSetting } from "@/lib/settings";
import {
  type PauseLength,
  type PreviewFailure,
  pauseUntil,
  previewSource,
  removeSubscription,
  SAMPLE_FEED_URL,
  setAutoUpdate,
  setPause,
  subscribe,
} from "@/lib/sources";
import { loadAccount, saveBeforeSignOut, syncLine } from "@/lib/sync";
import {
  useLoaded,
  useSettings,
  useStartData,
  useSyncActivity,
  useUnsavedReviewCount,
} from "@/lib/use-device-data";
import { messages } from "@/messages/en";
import { Account } from "@/screens/account";
import { AddSource } from "@/screens/add-source";
import { FirstLoad } from "@/screens/first-load";
import { Preview, type PreviewState } from "@/screens/preview";
import { SourceScreen } from "@/screens/source";
import { Sources } from "@/screens/sources";
import { Today } from "@/screens/today";
import { INITIAL_SEARCH, type SearchState, SearchTab } from "@/search-tab";

/** A destination's own screen, or a screen opened from it. */
type ScreenName = "destination" | "add" | "preview" | "session" | "source";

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
 * The signed-in app: the destinations Today, Search, Sources and Account
 * (ACC-6) in the tab bar or rail, adding a source from Today or Sources (SRC-6 to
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
  // Sessions read their own data; Today is read again once they end.
  const data = useStartData(user.id, screens.screen === "session");
  const settings = useSettings();
  const unsavedReviews = useUnsavedReviewCount();
  const online = useOnline();
  const activity = useSyncActivity();
  // A device that hasn't loaded the account's data loads it first (SYNC-9).
  const loaded = useLoaded();
  const [loadFailed, setLoadFailed] = useState(false);
  const load = useCallback(() => {
    setLoadFailed(false);
    loadAccount().catch(() => setLoadFailed(true));
  }, []);
  useEffect(() => {
    if (loaded === false) load();
  }, [loaded, load]);
  // Kept while the user moves between destinations, until the app closes (SEARCH-15).
  const [searchState, setSearchState] = useState<SearchState>(INITIAL_SEARCH);

  const [url, setUrl] = useState("");
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewState>({ kind: "loading" });
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  // A preview that arrives after the user left its screen is dropped.
  const request = useRef(0);
  // The source screen (SRC-20 to SRC-25): which source, a change on its way, why one failed.
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  const [changeError, setChangeError] = useState<string | null>(null);
  const [sourcesNotice, setSourcesNotice] = useState<string | null>(null);

  function openSource(feedId: string) {
    setSourceId(feedId);
    setChangeError(null);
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

  async function removeSource(feedId: string, title: string) {
    if (!(await changeSource(() => removeSubscription(feedId)))) return;
    setSourcesNotice(messages.sources.removed(title));
    screens.back();
  }

  function leave() {
    request.current++;
    setChecking(false);
    screens.back();
  }

  async function addSample() {
    const id = ++request.current;
    setAddError(null);
    screens.open("preview");
    if (!navigator.onLine) {
      setPreview({ kind: "failed", message: messages.addSource.offline });
      return;
    }
    setPreview({ kind: "loading" });
    const result = await previewSource(SAMPLE_FEED_URL);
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
    setSourcesNotice(null);
    screens.home();
    setDestination(next);
    setNavigated(true);
  }

  function openAdd() {
    setCheckError(null);
    screens.open("add");
  }

  if (loaded === undefined) return null;
  // The first load has no tab bar (SYNC-9, SYNC-10).
  if (!loaded) return <FirstLoad failed={loadFailed} onTryAgain={load} />;

  // Sessions run full-screen, without the tab bar or the rail.
  return (
    <MoveFocus.Provider value={screens.moved || navigated}>
      {screens.screen === "session" ? (
        <LearnSession
          key={round}
          account={user.id}
          onLeave={screens.back}
          onKeepGoing={() => setRound(round + 1)}
        />
      ) : (
        <Navigation current={destination} onSelect={select}>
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
            busy={changing}
            error={changeError}
            onBack={screens.back}
            onAutoUpdateChange={(on) => void changeSource(() => setAutoUpdate(source.feedId, on))}
            onPause={(length: PauseLength) =>
              void changeSource(() => setPause(source.feedId, pauseUntil(length, new Date())))
            }
            onResume={() => void changeSource(() => setPause(source.feedId, null))}
            onRemove={() => void removeSource(source.feedId, source.title)}
          />
        );
      }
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
      default:
        return destinationScreen();
    }
  }

  function destinationScreen(): ReactNode {
    if (destination === "account") {
      return (
        <Account
          email={user.email}
          unsavedReviews={unsavedReviews}
          sync={syncLine(unsavedReviews, online, activity)}
          onSaveProgress={() => saveBeforeSignOut()}
          onSignOut={onSignOut}
          onInstall={onInstall}
          settings={settings}
          onSettingChange={(name, value) => void saveSetting(name, value)}
          offline={!online}
        />
      );
    }
    if (destination === "search") {
      return <SearchTab state={searchState} onStateChange={setSearchState} onAddSource={openAdd} />;
    }
    if (!data) return null;
    if (destination === "sources") {
      return (
        <Sources
          sources={data.sources}
          notice={sourcesNotice}
          onOpenSource={openSource}
          onAddSample={() => void addSample()}
          onAddSource={openAdd}
        />
      );
    }
    return (
      <Today
        data={data}
        onAddSample={() => void addSample()}
        onAddSource={openAdd}
        onLearn={() => {
          setRound(round + 1);
          screens.open("session");
        }}
      />
    );
  }
}
