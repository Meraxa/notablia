import { SignedIn } from "./signed-in";

export default { title: "Screens / Signed in" };

export const Default = () => <SignedIn email="you@gmail.com" onSignOut={() => {}} />;

export const LongAddress = () => (
  <SignedIn email="a.rather.long.name.for.an.address@googlemail.com" onSignOut={() => {}} />
);
