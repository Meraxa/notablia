import { LogIn } from "lucide-react";
import { Button } from "./button";

export default { title: "UI / Button" };

export const Variants = () => (
  <div className="flex flex-wrap gap-2">
    <Button variant="primary">Continue</Button>
    <Button>Show answer</Button>
  </div>
);

export const WithIcon = () => (
  <Button variant="primary">
    <LogIn aria-hidden="true" className="size-5" />
    Continue with Google
  </Button>
);

export const Disabled = () => (
  <div className="flex flex-wrap gap-2">
    <Button variant="primary" disabled>
      Signing in…
    </Button>
    <Button disabled>Show answer</Button>
  </div>
);

export const FullWidth = () => (
  <Button variant="primary" className="w-full">
    Continue with Google
  </Button>
);

export const AsLink = () => (
  <Button asChild>
    <a href="#install">Install</a>
  </Button>
);

/** An icon without visible text, as in a screen's header: it has an accessible name. */
export const Icon = () => (
  <Button variant="icon" aria-label="Sign in">
    <LogIn aria-hidden="true" className="size-6" />
  </Button>
);

/** A way out below a card's main action. */
export const Quiet = () => (
  <div className="max-w-sm">
    <Button variant="quiet" className="w-full">
      Can't listen now
    </Button>
  </div>
);

/** A whole list row that opens something (`ListRowButton`). */
export const Row = () => (
  <div className="max-w-sm px-4">
    <Button variant="row">
      <span>How notablia works</span>
      <span className="ml-auto text-muted">19 items</span>
    </Button>
  </div>
);
