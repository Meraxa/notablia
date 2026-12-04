import { SignedIn } from "./signed-in";

export default { title: "Screens / Signed in" };

const noop = () => {};

export const Default = () => (
  <SignedIn email="you@gmail.com" unsavedReviews={0} onSignOut={noop} onInstall={null} />
);

export const LongAddress = () => (
  <SignedIn
    email="a.rather.long.name.for.an.address@googlemail.com"
    unsavedReviews={0}
    onSignOut={noop}
    onInstall={null}
  />
);

/** The browser offers installation (APP-2). */
export const Installable = () => (
  <SignedIn email="you@gmail.com" unsavedReviews={0} onSignOut={noop} onInstall={noop} />
);

/** The tallest body: an address on two lines and the Install button. */
export const LongAddressInstallable = () => (
  <SignedIn
    email="a.rather.long.name.for.an.address@googlemail.com"
    unsavedReviews={0}
    onSignOut={noop}
    onInstall={noop}
  />
);
