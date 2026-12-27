import { useState } from "react";
import { Navigation } from "@/components/navigation";
import type { SourceChanges } from "@/lib/changes";
import { Changes, type ChangesState } from "./changes";

export default { title: "Screens / Changes" };

const noop = () => {};

const changes: SourceChanges = {
  feedId: "f1",
  fromVersionId: "v1",
  toVersionId: "v2",
  added: [
    {
      itemId: "day",
      headline: "Learning day",
      content: {
        kind: "concept",
        accept: [],
        image: null,
        body: "notablia's day starts at **4:00**, not at midnight, so a late session still counts for the day you lived through.",
      },
    },
    {
      itemId: "q",
      headline: "We are what we repeatedly do.",
      content: {
        kind: "quote",
        text: "We are what we repeatedly do.",
        work: { type: "book", title: "The Story of Philosophy", author: "Will Durant" },
        note: null,
      },
    },
  ],
  changed: [
    {
      itemId: "r",
      headline: "Retrievability",
      content: {
        kind: "concept",
        accept: [],
        image: null,
        body: "The probability of recalling an item at a given moment.",
      },
      fields: [
        {
          field: "body",
          before: { text: "How likely you are to remember a card right now.", markdown: true },
          after: {
            text: "The probability of recalling an item at a given moment. FSRS plans the next review for when it falls to your desired retention.",
            markdown: true,
          },
        },
      ],
      policy: null,
      big: true,
      canStartOver: true,
      skillIds: ["f1/r/recall"],
      revision: "sha256:r2",
    },
    {
      itemId: "s",
      headline: "Stability",
      content: null,
      fields: [
        {
          field: "body",
          before: { text: "How many days it takes to fall to 90%.", markdown: true },
          after: { text: "How many days it takes for your recall to fall to 90%.", markdown: true },
        },
      ],
      policy: null,
      big: false,
      canStartOver: true,
      skillIds: ["f1/s/recall"],
      revision: "sha256:s2",
    },
    {
      itemId: "fields",
      headline: "Feed item fields",
      content: null,
      fields: [],
      policy: { before: "memorize", after: "reference" },
      big: false,
      canStartOver: false,
      skillIds: ["f1/fields/recall"],
      revision: "sha256:f1",
    },
  ],
  removed: [
    {
      itemId: "d",
      headline: "Difficulty",
      content: {
        kind: "concept",
        image: null,
        accept: [],
        body: "How hard a card is for you, from 1 to 10.",
      },
    },
  ],
};

function Story({
  state,
  offline = false,
  updating = false,
  error = null,
}: {
  state: ChangesState;
  offline?: boolean;
  updating?: boolean;
  error?: string | null;
}) {
  const [startOver, setStartOver] = useState<ReadonlySet<string>>(new Set(["r"]));
  return (
    <Navigation current="today" onSelect={noop} sourcesMarked>
      <Changes
        title="How notablia works"
        state={state}
        startOver={startOver}
        onStartOverChange={(itemId, on) => {
          const next = new Set(startOver);
          if (on) next.add(itemId);
          else next.delete(itemId);
          setStartOver(next);
        }}
        offline={offline}
        updating={updating}
        error={error}
        onBack={noop}
        onUpdate={noop}
      />
    </Navigation>
  );
}

/** New, changed and removed items, with a big change started over (UPD-22). */
export const Default = () => <Story state={{ kind: "ready", changes }} />;

/** Only changes: empty sections are left out. */
export const OnlyChanged = () => (
  <Story state={{ kind: "ready", changes: { ...changes, added: [], removed: [] } }} />
);

/** While the new version loads. */
export const Loading = () => <Story state={{ kind: "loading" }} />;

/** Offline, the new version can't be read (UPD-22). */
export const Offline = () => <Story state={{ kind: "offline" }} offline />;

/** The update is on its way. */
export const Updating = () => <Story state={{ kind: "ready", changes }} updating />;

/** The update failed. */
export const Failed = () => (
  <Story
    state={{ kind: "ready", changes }}
    error="notablia can't be reached right now. Please try again."
  />
);
