import { SignIn } from "./sign-in";

export default { title: "Screens / Sign-in" };

const noop = () => {};

export const Default = () => <SignIn failure={null} busy={false} onContinue={noop} />;

export const Cancelled = () => <SignIn failure="cancelled" busy={false} onContinue={noop} />;

export const Failed = () => <SignIn failure="failed" busy={false} onContinue={noop} />;

export const Opening = () => <SignIn failure={null} busy onContinue={noop} />;
