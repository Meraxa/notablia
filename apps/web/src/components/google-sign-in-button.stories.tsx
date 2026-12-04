import { GoogleSignInButton } from "./google-sign-in-button";

export default { title: "Components / Google sign-in button" };

const noop = () => {};

export const Default = () => (
  <div className="max-w-sm">
    <GoogleSignInButton onClick={noop} />
  </div>
);

export const Busy = () => (
  <div className="max-w-sm">
    <GoogleSignInButton onClick={noop} busy />
  </div>
);
