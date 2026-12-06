import type { ReactNode } from "react";
import { Done } from "./done";

export default { title: "Screens / Done" };

const noop = () => {};

// As in the app, the done screen is centered in the height of the page.
const Page = ({ children }: { children: ReactNode }) => (
  <div className="grid min-h-dvh">{children}</div>
);

/** A first session (SCH-13). */
export const Tomorrow = () => (
  <Page>
    <Done rated={14} next={{ when: "tomorrow" }} onBack={noop} />
  </Page>
);

/** A card comes back later today. */
export const Soon = () => (
  <Page>
    <Done rated={6} next={{ when: "today", in: { amount: 25, unit: "min" } }} onBack={noop} />
  </Page>
);

/** The next review is days away. */
export const Later = () => (
  <Page>
    <Done rated={1} next={{ when: "later", days: 3 }} onBack={noop} />
  </Page>
);
