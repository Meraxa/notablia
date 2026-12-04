import { SignedIn } from "./signed-in";

export default { title: "Screens / Signed in" };

const noop = () => {};

export const Default = () => <SignedIn email="you@gmail.com" unsavedReviews={0} onSignOut={noop} />;

export const LongAddress = () => (
  <SignedIn
    email="a.rather.long.name.for.an.address@googlemail.com"
    unsavedReviews={0}
    onSignOut={noop}
  />
);
