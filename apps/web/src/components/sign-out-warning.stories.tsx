import { SignOutWarning } from "./sign-out-warning";

export default { title: "Components / Sign-out warning" };

const noop = () => {};

export const Several = () => (
  <SignOutWarning open onOpenChange={noop} unsavedReviews={3} onConfirm={noop} />
);

export const One = () => (
  <SignOutWarning open onOpenChange={noop} unsavedReviews={1} onConfirm={noop} />
);
