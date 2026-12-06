import { messages } from "@/messages/en";
import { AddSource } from "./add-source";

export default { title: "Screens / Add a source" };

const noop = () => {};
const base = {
  onUrlChange: noop,
  onCheck: noop,
  onBack: noop,
  checking: false,
  error: null,
  offline: false,
};

export const Empty = () => <AddSource {...base} url="" />;

export const Checking = () => <AddSource {...base} url="https://example.com/learn.json" checking />;

/** An error with a reason from the source function (SRC-13). */
export const NotReachable = () => (
  <AddSource
    {...base}
    url="https://example.com/notes"
    error={`${messages.addSource.errors["not-reachable"]} The server answered 404 Not Found.`}
  />
);

export const InvalidAddress = () => (
  <AddSource {...base} url="http://example.com" error={messages.addSource.errors["invalid-url"]} />
);

/** Without a connection (SRC-11). */
export const Offline = () => <AddSource {...base} url="" offline />;
