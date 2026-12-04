import { Offline } from "./offline";

export default { title: "Screens / Offline" };

const noop = () => {};

export const NoConnection = () => <Offline reason="offline" onTryAgain={noop} />;

export const Unreachable = () => <Offline reason="unreachable" onTryAgain={noop} />;
