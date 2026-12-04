import { SignIn } from "./sign-in";

export default { title: "Screens / Sign-in" };

const noop = () => {};

export const Default = () => (
  <SignIn failure={null} busy={false} onContinue={noop} onInstall={null} />
);

export const Cancelled = () => (
  <SignIn failure="cancelled" busy={false} onContinue={noop} onInstall={null} />
);

export const Failed = () => (
  <SignIn failure="failed" busy={false} onContinue={noop} onInstall={null} />
);

export const Opening = () => <SignIn failure={null} busy onContinue={noop} onInstall={null} />;

/** The browser offers installation (APP-2). */
export const Installable = () => (
  <SignIn failure={null} busy={false} onContinue={noop} onInstall={noop} />
);

/** The tallest body: a note and the Install button. */
export const CancelledInstallable = () => (
  <SignIn failure="cancelled" busy={false} onContinue={noop} onInstall={noop} />
);
