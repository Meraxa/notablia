import { type ReactNode, useId, useState } from "react";
import { Card } from "@/components/card";
import { ExternalLink } from "@/components/external-link";
import { Heading } from "@/components/heading";
import { LessonsCard } from "@/components/lessons-card";
import { Notice } from "@/components/notice";
import { PauseDialog } from "@/components/pause-dialog";
import { RemoveDialog } from "@/components/remove-dialog";
import { Screen } from "@/components/screen";
import { SourceCredits } from "@/components/source-credits";
import { StartOverDialog } from "@/components/start-over-dialog";
import { SwitchField } from "@/components/switch-field";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { FileButton } from "@/components/ui/file-button";
import type { DeviceCourse } from "@/lib/courses";
import { type FetchFailure, PAUSED_INDEFINITELY } from "@/lib/db";
import { FAILURE_SHOWS_AFTER_MS } from "@/lib/failures";
import type { SourceLearning } from "@/lib/session";
import { FEED_FILE_TYPES, homepageHost, type PauseLength } from "@/lib/sources";
import type { StartSource } from "@/lib/start";
import type { SourceLoss } from "@/lib/start-over";
import type { SourceFiles } from "@/lib/use-source-files";
import { messages } from "@/messages/en";

type SourceScreenProps = {
  source: StartSource;
  now: Date;
  /** Without a connection, nothing can be changed (SRC-25). */
  offline: boolean;
  /** A change is on its way to the account. */
  busy: boolean;
  /** Why the last change failed. */
  error: string | null;
  /** **Back** to what it opened from in the panel (HOME-4); undefined when it opened from the page. */
  onBack: (() => void) | undefined;
  /** How many of its sounds and pictures are here, until all are (MEDIA-14, MEDIA-15). */
  files?: SourceFiles | null;
  learning?: SourceLearning;
  loadingLearning?: boolean;
  /** The source's items, after the settings (SRC-28). */
  items?: ReactNode;
  onLearn: (extraCount?: number) => void;
  /** Opens the changes view of the source's update (UPD-22). */
  onShowChanges: () => void;
  /** Accepts the source's update (UPD-12). */
  onUpdate: () => void;
  /** A note about what just happened, such as an accepted update (UPD-21). */
  notice?: string | null;
  onAutoUpdateChange: (on: boolean) => void;
  onPause: (length: PauseLength) => void;
  onResume: () => void;
  onRemove: () => void;
  /** **Start over**, when something was learned in it (SRC-47); null otherwise. */
  startOver?: {
    /** What is lost, counted when the user asks for it. */
    loss: () => SourceLoss;
    onStartOver: () => void;
    /** It is being stored. */
    busy: boolean;
  } | null;
  /** The source's lessons, when it is a course (CRS-17). */
  course?: DeviceCourse | null;
  onOpenLesson?: (itemId: string) => void;
  /** A source from a file or an agent: sends a newer file as its new version (HOST-7). */
  onUpdateFromFile?: (file: File) => void;
  /** A hosted source: saves its accepted copy as a file (HOST-11). */
  onExport?: () => void;
  /** The export's file is being made. */
  exporting?: boolean;
  /** Why the last export failed. */
  exportError?: string | null;
  /** Forgets a failed export, as the Remove dialog opens or closes. */
  onClearExportError?: () => void;
};

/** Why the checks fail, in the words of SRC-13 to SRC-17 (UPD-23). */
function failureReason(failure: FetchFailure): string {
  const text = messages.source.failure[failure.error] ?? messages.source.failure["not-reachable"];
  if (failure.error === "not-reachable" && failure.detail) return failure.detail;
  return failure.detail && failure.error === "invalid" ? `${text} ${failure.detail}` : (text ?? "");
}

/** Where a hosted source comes from (HOST-6, UP-9). */
function provenance({ origin, addedAt, uploadedAt }: StartSource): string {
  const m = messages.source;
  switch (origin) {
    case "repository":
      return m.uploaded(uploadedAt ?? addedAt);
    case "agent":
      return m.addedByAgent(addedAt);
    default:
      return m.addedFromFile(addedAt);
  }
}

/**
 * A source's panel, opened from its card in Library: its author, homepage,
 * address and items, whether it is paused, why its updates can't be checked,
 * its last update, **Update automatically**, **Pause** or **Resume**, and
 * **Remove** (docs/architecture/sources.md, "The source panel"). A course's
 * panel starts with its lessons (CRS-17). A hosted source says where it
 * comes from and when instead of its address, and has **Export**: with
 * **Update from a file** for one from a file or an agent (HOST-6), and with
 * **Update automatically** for one its repository uploads (UP-9, UP-11).
 */
export function SourceScreen({
  source,
  now,
  offline,
  busy,
  error,
  onBack,
  files = null,
  learning,
  loadingLearning = false,
  items,
  onLearn,
  onShowChanges,
  onUpdate,
  notice,
  onAutoUpdateChange,
  onPause,
  onResume,
  onRemove,
  startOver = null,
  course = null,
  onOpenLesson = () => {},
  onUpdateFromFile = () => {},
  onExport = () => {},
  exporting = false,
  exportError = null,
  onClearExportError = () => {},
}: SourceScreenProps) {
  const m = messages.source;
  const learn = messages.sourceLearning;
  const extraLabel =
    learning?.kind === "extra" ? learn.extra(learning.count, source.sort === "vocabulary") : null;
  const [pausing, setPausing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [asking, setAsking] = useState<SourceLoss | null>(null);
  const noticeId = useId();
  if (loadingLearning) {
    return (
      <Screen title={source.title} onBack={onBack}>
        <Card>
          <Text tone="muted">{learn.loading}</Text>
        </Card>
      </Screen>
    );
  }
  const mainLesson = course?.next != null && !course.paused;
  const mainUpdate = !mainLesson && source.update !== null && !offline;
  const learningVariant = mainLesson || mainUpdate ? "secondary" : "primary";
  // An export's error belongs where it was asked for: the screen or the dialog.
  const toggleRemoving = (open: boolean) => {
    setRemoving(open);
    onClearExportError();
  };
  const host = homepageHost(source.homepage);
  // A hosted source has no address (HOST-15).
  const hosted = source.url === null;
  const fromRepository = source.origin === "repository";
  const autoUpdateHint = fromRepository
    ? m.autoUpdateUploads[source.autoUpdate ? "on" : "off"]
    : m.autoUpdateHint;
  const failing =
    source.failure !== null &&
    now.getTime() - source.failure.since.getTime() > FAILURE_SHOWS_AFTER_MS;
  // Offline nothing can be used (SRC-25); while a change is on its way, the
  // controls ignore more but keep the focus (aria-disabled, DS-12).
  const whenFree = (action: () => void) => () => {
    if (!busy) action();
  };
  return (
    <Screen title={source.title} onBack={onBack} describedBy={notice ? noticeId : undefined}>
      {notice && <Notice id={noticeId}>{notice}</Notice>}
      {course && (
        <LessonsCard
          lessons={course.lessons}
          finished={course.finished}
          paused={course.paused}
          onOpen={onOpenLesson}
        />
      )}
      <Card>
        <Heading hidden>{m.about}</Heading>
        {source.author && <Text>{m.by(source.author)}</Text>}
        {source.description && <Text>{source.description}</Text>}
        {host && source.homepage && <ExternalLink href={source.homepage}>{host}</ExternalLink>}
        <Text tone="muted" size="sm">
          {source.url ?? provenance(source)}
        </Text>
        <Text>{messages.preview.items(source.itemCount, source.policyCounts)}</Text>
        {files && (
          <Text tone="muted" size="sm">
            {m.files(files.onDevice, files.total, files.what, files.rest)}
          </Text>
        )}
        <SourceCredits license={source.license} credits={source.credits} />
      </Card>

      {source.update && (
        <Card>
          <Heading variant="section">{m.updateAvailable}</Heading>
          <div className="grid gap-1">
            <Text>{messages.updates.counts(source.update)}</Text>
            {source.update.big > 0 && (
              <Text tone="muted" size="sm">
                {messages.updates.big(source.update.big)}
              </Text>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button className="flex-1" disabled={offline} onClick={whenFree(onShowChanges)}>
              {messages.updates.showChanges}
            </Button>
            <Button
              variant={mainUpdate ? "primary" : "secondary"}
              className="flex-1"
              disabled={offline}
              aria-disabled={busy || undefined}
              onClick={whenFree(onUpdate)}
            >
              {messages.updates.update}
            </Button>
          </div>
        </Card>
      )}

      {source.paused && source.pausedUntil && (
        <Card>
          <div className="grid gap-1">
            <Text weight="semibold">
              {m.pausedUntil(
                source.pausedUntil,
                source.pausedUntil.getTime() === PAUSED_INDEFINITELY.getTime(),
              )}
            </Text>
            <Text tone="muted">{m.pausedNote}</Text>
          </div>
        </Card>
      )}

      {failing && source.failure && (
        <Card>
          <div className="grid gap-1">
            <Text>
              {m.failingSince(source.failure.since)} {failureReason(source.failure)}
            </Text>
            <Text tone="muted">{m.itemsStay}</Text>
          </div>
        </Card>
      )}

      {!source.paused &&
        learning &&
        (learning.kind === "ready" ? (
          <Button
            variant={learningVariant}
            aria-label={learn.learnFor(source.title)}
            onClick={() => onLearn()}
          >
            {learn.learn}
          </Button>
        ) : learning.kind === "extra" && extraLabel ? (
          <Card>
            <Text tone="muted">{learn.extraNote}</Text>
            <Button
              variant={learningVariant}
              aria-label={learn.extraFor(extraLabel, source.title)}
              onClick={() => onLearn(learning.count)}
            >
              {extraLabel}
            </Button>
          </Card>
        ) : learning.kind === "none" && learning.next ? (
          <Card>
            <Text tone="muted">{messages.done.nextReview(learning.next)}</Text>
          </Card>
        ) : null)}

      <Card>
        <Heading hidden>{m.settings}</Heading>
        {source.lastUpdate && (
          <Text tone="muted" size="sm">
            {m.lastUpdate(source.lastUpdate.at, source.lastUpdate)}
          </Text>
        )}
        {(!hosted || fromRepository) && (
          <SwitchField
            label={m.autoUpdate}
            hint={autoUpdateHint}
            checked={source.autoUpdate}
            onCheckedChange={onAutoUpdateChange}
            disabled={offline}
            busy={busy}
          />
        )}
        {hosted && (
          // Sized by their labels, so "Update from a file" stays on one line.
          <div className="flex flex-wrap gap-2">
            {!fromRepository && (
              <FileButton
                className="grow"
                accept={FEED_FILE_TYPES}
                onFile={onUpdateFromFile}
                disabled={offline}
                aria-disabled={busy || undefined}
              >
                {m.updateFromFile}
              </FileButton>
            )}
            <Button
              className="grow"
              disabled={offline}
              aria-disabled={busy || undefined}
              onClick={whenFree(onExport)}
            >
              {m.export}
            </Button>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {source.paused ? (
            <Button
              className="flex-1"
              disabled={offline}
              aria-disabled={busy || undefined}
              onClick={whenFree(onResume)}
            >
              {m.resume}
            </Button>
          ) : (
            <Button
              className="flex-1"
              disabled={offline}
              aria-disabled={busy || undefined}
              onClick={whenFree(() => setPausing(true))}
            >
              {m.pause}
            </Button>
          )}
          {startOver && (
            // It changes the progress and not the source, so it works offline (SRC-25, SRC-47).
            <Button
              className="flex-1"
              aria-disabled={busy || startOver.busy || undefined}
              onClick={whenFree(() => {
                if (!startOver.busy) setAsking(startOver.loss());
              })}
            >
              {startOver.busy ? messages.startOver.source.busy : messages.startOver.action}
            </Button>
          )}
          <Button
            className="flex-1"
            disabled={offline}
            aria-disabled={busy || undefined}
            onClick={whenFree(() => toggleRemoving(true))}
          >
            {m.remove}
          </Button>
        </div>
        {error && <Notice>{error}</Notice>}
        {exportError && <Notice>{exportError}</Notice>}
        {offline && <Notice>{m.offline}</Notice>}
      </Card>

      {items}

      {startOver && asking && (
        <StartOverDialog
          open
          onOpenChange={() => setAsking(null)}
          title={messages.startOver.source.title(source.title)}
          text={messages.startOver.source.text(asking)}
          onStartOver={startOver.onStartOver}
        />
      )}
      <PauseDialog
        open={pausing}
        onOpenChange={setPausing}
        title={source.title}
        onPause={onPause}
      />
      <RemoveDialog
        open={removing}
        onOpenChange={toggleRemoving}
        title={source.title}
        onRemove={onRemove}
        exportFirst={hosted ? { onExport, exporting, error: exportError, offline } : undefined}
      />
    </Screen>
  );
}
