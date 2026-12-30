import type { ComponentProps, ReactNode } from "react";
import { Done } from "./done";

export default { title: "Screens / Done" };

const noop = () => {};

type DoneProps = ComponentProps<typeof Done>;

function oneSource(
  waiting: DoneProps["waiting"],
  next: DoneProps["next"],
  offered: number | null,
  other: number,
  shown = 5,
) {
  return () => (
    <Page>
      <Done
        shown={shown}
        waiting={waiting}
        next={next}
        scope={{
          source: { feedId: "words", title: "English vocabulary", sort: "vocabulary" },
          other,
          offered,
          onExtra: noop,
        }}
        onKeepGoing={noop}
        onBack={noop}
      />
    </Page>
  );
}

export const OneSourceKeepGoing = oneSource(3, null, null, 5);
export const OneSourceExtra = oneSource(null, null, 1, 4);
export const OneSourceNextReview = oneSource(null, { when: "tomorrow" }, null, 0);
export const OneSourceNothing = oneSource(null, null, null, 0);
export const OneSourceAlreadyDone = oneSource(null, null, null, 0, 0);

// As in the app, the done screen is centered in the height of the page.
const Page = ({ children }: { children: ReactNode }) => (
  <div className="grid min-h-dvh">{children}</div>
);

/** The session reached its size and more is waiting (SCH-13, SCH-18). */
export const KeepGoing = () => (
  <Page>
    <Done shown={20} waiting={12} next={null} onKeepGoing={noop} onBack={noop} />
  </Page>
);

/** One more is waiting. */
export const OneMore = () => (
  <Page>
    <Done shown={5} waiting={1} next={null} onKeepGoing={noop} onBack={noop} />
  </Page>
);

/** Nothing is left today (SCH-13). */
export const Tomorrow = () => (
  <Page>
    <Done shown={14} waiting={null} next={{ when: "tomorrow" }} onKeepGoing={noop} onBack={noop} />
  </Page>
);

/** Marking the last card without answering anything today (SCH-13, SCH-28). */
export const NothingNow = () => (
  <Page>
    <Done shown={0} waiting={null} next={null} nothingNow onKeepGoing={noop} onBack={noop} />
  </Page>
);

/** A card comes back later today. */
export const Soon = () => (
  <Page>
    <Done
      shown={6}
      waiting={null}
      next={{ when: "today", in: { amount: 25, unit: "min" } }}
      onKeepGoing={noop}
      onBack={noop}
    />
  </Page>
);

/** The next review is days away. */
export const Later = () => (
  <Page>
    <Done
      shown={1}
      waiting={null}
      next={{ when: "later", days: 3 }}
      onKeepGoing={noop}
      onBack={noop}
    />
  </Page>
);
