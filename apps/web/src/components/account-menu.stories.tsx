import { useEffect, useRef } from "react";
import type { SyncLine } from "@/lib/sync";
import { AccountMenu } from "./account-menu";

export default { title: "Components / Account menu" };

const noop = () => {};

/** Opens the menu as a click does. */
function Story({
  email = "you@gmail.com",
  sync = { kind: "saved" },
  onInstall = null,
  open = true,
  saving = false,
}: {
  email?: string;
  sync?: SyncLine;
  onInstall?: (() => void) | null;
  open?: boolean;
  saving?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) box.current?.querySelector("button")?.click();
  }, [open]);
  return (
    <div ref={box} className="flex justify-end">
      <AccountMenu
        email={email}
        sync={sync}
        saving={saving}
        onSignOut={noop}
        onInstall={onInstall}
        onSettings={noop}
        onAgents={noop}
      />
    </div>
  );
}

export const Closed = () => <Story open={false} />;

/** The account, that everything is saved, and what the menu leads to (HOME-3, SYNC-11). */
export const Open = () => <Story />;

/** The browser offers installation (APP-2). */
export const Installable = () => <Story onInstall={noop} />;

/** Offline with unsaved reviews (SYNC-11). */
export const Offline = () => (
  <Story
    email="a.rather.long.name.for.an.address@googlemail.com"
    sync={{ kind: "offline", count: 12 }}
  />
);

/** Signing out saves the progress first (ACC-11). */
export const Saving = () => <Story open={false} saving />;
