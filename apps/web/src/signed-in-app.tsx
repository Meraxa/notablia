import { type ReactNode, useRef, useState } from "react";
import { MoveFocus } from "@/components/screen";
import { LearnSession } from "@/learn-session";
import type { User } from "@/lib/auth";
import { syncSources } from "@/lib/downloads";
import { useScreens } from "@/lib/navigation";
import { useOnline } from "@/lib/online";
import { type PreviewFailure, previewSource, SAMPLE_FEED_URL, subscribe } from "@/lib/sources";
import { useStartData, useUnsavedReviewCount } from "@/lib/use-device-data";
import { messages } from "@/messages/en";
import { Account } from "@/screens/account";
import { AddSource } from "@/screens/add-source";
import { Preview, type PreviewState } from "@/screens/preview";
import { Start } from "@/screens/start";

type ScreenName = "start" | "account" | "add" | "preview" | "session";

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
 * The signed-in app: the start screen, and from there the Account screen
 * (ACC-6), adding a source (SRC-6 to SRC-11) and sessions (SCH-9). Ending a
 * session goes back through the browser's history, like **Back**.
 */
export function SignedInApp({ user, onSignOut, onInstall }: SignedInAppProps) {
  const screens = useScreens<ScreenName>("start");
  const data = useStartData();
  const unsavedReviews = useUnsavedReviewCount();
  const online = useOnline();

  const [url, setUrl] = useState("");
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewState>({ kind: "loading" });
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  // A preview that arrives after the user left its screen is dropped.
  const request = useRef(0);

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

  return <MoveFocus.Provider value={screens.moved}>{current()}</MoveFocus.Provider>;

  function current(): ReactNode {
    switch (screens.screen) {
      case "account":
        return (
          <Account
            email={user.email}
            unsavedReviews={unsavedReviews}
            onSignOut={onSignOut}
            onInstall={onInstall}
            onBack={screens.back}
          />
        );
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
      case "session":
        return <LearnSession onLeave={screens.back} />;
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
        return data ? (
          <Start
            data={data}
            onAccount={() => screens.open("account")}
            onAddSample={() => void addSample()}
            onAddSource={() => {
              setCheckError(null);
              screens.open("add");
            }}
            onLearn={() => screens.open("session")}
          />
        ) : null;
    }
  }
}
