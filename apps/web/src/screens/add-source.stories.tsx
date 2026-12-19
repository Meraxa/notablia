import { Navigation } from "@/components/navigation";
import type { CatalogFeed } from "@/lib/catalog";
import { messages } from "@/messages/en";
import { AddSource } from "./add-source";

export default { title: "Screens / Add a source" };

const noop = () => {};
const catalog: CatalogFeed[] = [
  {
    url: "https://docs.notablia.dev/feeds/how-notablia-works/learn.json",
    title: "How notablia works",
    description:
      "Spaced repetition, sources, ratings and sessions: how notablia works, in short items.",
    itemCount: 19,
  },
  {
    url: "https://docs.notablia.dev/feeds/web-security-basics/learn.json",
    title: "Web security basics",
    description: "The ten most critical risks to web applications, and how to prevent each one.",
    itemCount: 20,
  },
];
const base = {
  onUrlChange: noop,
  onCheck: noop,
  onBack: noop,
  checking: false,
  error: null,
  offline: false,
  catalog,
  subscribed: new Set<string>(),
  onOpenFeed: noop,
  onFile: noop,
  checkingFile: false,
  fileError: null,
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

/** A chosen file is being checked (HOST-2). */
export const CheckingFile = () => <AddSource {...base} url="" checkingFile />;

/** A file the function refused, in the words of HOST-2. */
export const FileInvalid = () => (
  <AddSource
    {...base}
    url=""
    fileError={`${messages.addSource.errors.invalid} items[3].term is missing.`}
  />
);

/** The limit of 50 sources from files (HOST-4). */
export const TooManyFiles = () => (
  <AddSource {...base} url="" fileError={messages.addSource.errors["too-many-files"]} />
);

/** Without a connection (SRC-11). */
export const Offline = () => <AddSource {...base} url="" offline />;

/** A common feed the user already has says "Added" (CF-4). As in the app, in the navigation. */
export const CatalogWithAdded = () => (
  <Navigation current="sources" onSelect={noop}>
    <AddSource
      {...base}
      url=""
      subscribed={new Set(["https://docs.notablia.dev/feeds/how-notablia-works/learn.json"])}
    />
  </Navigation>
);

/** Without common feeds, the screen has only the feed address. */
export const WithoutCatalog = () => <AddSource {...base} url="" catalog={[]} />;
