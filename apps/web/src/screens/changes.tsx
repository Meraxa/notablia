import { useState } from "react";
import { Card } from "@/components/card";
import { ChangeItem } from "@/components/change-item";
import { FieldChange } from "@/components/field-change";
import { Heading } from "@/components/heading";
import { List } from "@/components/list";
import { Markdown } from "@/components/markdown";
import { Notice } from "@/components/notice";
import { Picture } from "@/components/picture";
import { QuoteContent } from "@/components/quote-card";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { WordContent } from "@/components/word-card";
import type { ShownContent } from "@/kinds";
import {
  type ChangedEntry,
  type ChangeEntry,
  lessonMarkdown,
  type SourceChanges,
} from "@/lib/changes";
import { messages } from "@/messages/en";

export type ChangesState =
  | { kind: "loading" }
  /** The new version can't be read without a connection (UPD-22). */
  | { kind: "offline" }
  | { kind: "failed" }
  | { kind: "ready"; changes: SourceChanges };

type ChangesProps = {
  /** The source's title. */
  title: string;
  state: ChangesState;
  /** The changed items whose **Start over** is on (UPD-10). */
  startOver: ReadonlySet<string>;
  onStartOverChange: (itemId: string, on: boolean) => void;
  /** Without a connection, **Update** waits (UPD-14). */
  offline: boolean;
  /** The update is on its way. */
  updating: boolean;
  /** Why the update failed. */
  error: string | null;
  onBack: () => void;
  onUpdate: () => void;
};

function Content({ content }: { content: ShownContent | null }) {
  if (!content) return null;
  if (content.kind === "concept") {
    return (
      <>
        {/* The device has only the pictures of accepted versions (MEDIA-10): its description stands in. */}
        {content.image && <Picture picture={null} alt={content.image.alt} size="large" />}
        <Markdown>{content.body}</Markdown>
      </>
    );
  }
  if (content.kind === "vocab") return <WordContent word={content.word} />;
  // A lesson's text steps, one after another (CRS-7).
  if (content.kind === "lesson") return <Markdown>{lessonMarkdown(content.texts)}</Markdown>;
  return <QuoteContent text={content.text} work={content.work} note={content.note} />;
}

/** The language of a word's headline. */
const headlineLang = ({ content }: ChangeEntry) =>
  content?.kind === "vocab" ? content.word.language : undefined;

/**
 * The changes view of a source's update (UPD-22): **New**, **Changed** and
 * **Removed**, each with its count, leaving out empty ones. Each item opens
 * in place, one at a time: a new or removed item shows its content, a
 * changed item each changed field **Before** and **Now** and a changed
 * policy. A changed item the user has learned offers **Start over**, on for
 * a big change. The screen ends with **Update**.
 */
export function Changes({
  title,
  state,
  startOver,
  onStartOverChange,
  offline,
  updating,
  error,
  onBack,
  onUpdate,
}: ChangesProps) {
  const m = messages.changes;
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (key: string) => (next: boolean) => setOpen(next ? key : null);

  const plain = (section: string, entries: readonly ChangeEntry[]) =>
    entries.map((entry) => (
      <ChangeItem
        key={entry.itemId}
        headline={entry.headline}
        lang={headlineLang(entry)}
        open={open === `${section}/${entry.itemId}`}
        onOpenChange={toggle(`${section}/${entry.itemId}`)}
      >
        <Content content={entry.content} />
      </ChangeItem>
    ));

  const changed = (entries: readonly ChangedEntry[]) =>
    entries.map((entry) => (
      <ChangeItem
        key={entry.itemId}
        headline={entry.headline}
        lang={headlineLang(entry)}
        badge={entry.big ? m.bigChange : undefined}
        open={open === `changed/${entry.itemId}`}
        onOpenChange={toggle(`changed/${entry.itemId}`)}
        startOver={
          entry.canStartOver
            ? {
                checked: startOver.has(entry.itemId),
                onCheckedChange: (on) => onStartOverChange(entry.itemId, on),
                disabled: updating,
              }
            : undefined
        }
      >
        {entry.fields.map((field) => (
          <FieldChange
            key={field.field}
            label={m.fields[field.field] ?? field.field}
            before={field.before}
            after={field.after}
          />
        ))}
        {entry.policy && (
          <div className="grid gap-1">
            <Text tone="muted" size="sm">
              {m.policy}
            </Text>
            <Text>{m.policyChange(entry.policy.before, entry.policy.after)}</Text>
          </div>
        )}
      </ChangeItem>
    ));

  return (
    <Screen title={m.title(title)} onBack={onBack}>
      {state.kind === "loading" && (
        <Card>
          <Text tone="muted">{m.loading}</Text>
        </Card>
      )}
      {state.kind === "offline" && <Notice>{m.offline}</Notice>}
      {state.kind === "failed" && <Notice>{messages.updates.failed}</Notice>}
      {state.kind === "ready" && (
        <>
          {state.changes.added.length > 0 && (
            <Card>
              <Heading>{m.added(state.changes.added.length)}</Heading>
              <List>{plain("added", state.changes.added)}</List>
            </Card>
          )}
          {state.changes.changed.length > 0 && (
            <Card>
              <Heading>{m.changed(state.changes.changed.length)}</Heading>
              <List>{changed(state.changes.changed)}</List>
            </Card>
          )}
          {state.changes.removed.length > 0 && (
            <Card>
              <Heading>{m.removed(state.changes.removed.length)}</Heading>
              <Text tone="muted" size="sm">
                {m.removedNote}
              </Text>
              <List>{plain("removed", state.changes.removed)}</List>
            </Card>
          )}
          <Button
            variant="primary"
            className="w-full"
            disabled={offline}
            aria-disabled={updating || undefined}
            onClick={() => {
              if (!updating) onUpdate();
            }}
          >
            {updating ? messages.updates.updating : messages.updates.update}
          </Button>
          {offline && <Notice>{messages.updates.offline}</Notice>}
          {error && <Notice>{error}</Notice>}
        </>
      )}
    </Screen>
  );
}
