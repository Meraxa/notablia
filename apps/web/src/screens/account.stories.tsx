import { Account } from "./account";

export default { title: "Screens / Account" };

const noop = () => {};

export const Default = () => (
  <Account
    email="you@gmail.com"
    unsavedReviews={0}
    onSignOut={noop}
    onInstall={null}
    onBack={noop}
  />
);

export const LongAddress = () => (
  <Account
    email="a.rather.long.name.for.an.address@googlemail.com"
    unsavedReviews={0}
    onSignOut={noop}
    onInstall={null}
    onBack={noop}
  />
);

/** The browser offers installation (APP-2). */
export const Installable = () => (
  <Account
    email="you@gmail.com"
    unsavedReviews={0}
    onSignOut={noop}
    onInstall={noop}
    onBack={noop}
  />
);
