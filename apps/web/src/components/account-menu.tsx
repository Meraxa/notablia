import { Bot, CircleHelp, Download, LogOut, Settings } from "lucide-react";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem, MenuLabel, MenuLink } from "@/components/ui/menu";
import type { SyncLine } from "@/lib/sync";
import { messages } from "@/messages/en";

const HELP = "https://docs.notablia.dev/guide/";

type AccountMenuProps = {
  email: string;
  /** Where this device's progress stands (SYNC-11). */
  sync: SyncLine;
  /** Signing out saves the progress first (ACC-11). */
  saving: boolean;
  onSignOut: () => void;
  /** Opens the browser's install dialog; null without an offer (APP-2, APP-3). */
  onInstall: (() => void) | null;
  onSettings: () => void;
  onAgents: () => void;
};

/** The status line's text (SYNC-11). */
function syncText(line: SyncLine): string {
  const m = messages.sync;
  return line.kind === "saved" ? m.saved : m[line.kind](line.count);
}

/**
 * The account's button at the end of the bar, with its menu (HOME-3): who is
 * signed in and whether the progress is saved, the settings, the agents, and
 * signing out (ACC-6), which first saves the progress and says so (ACC-11).
 */
export function AccountMenu({
  email,
  sync,
  saving,
  onSignOut,
  onInstall,
  onSettings,
  onAgents,
}: AccountMenuProps) {
  const m = messages.accountMenu;
  return (
    <div className="flex items-center gap-3">
      <div role="status">
        {saving && (
          <Text tone="muted" size="sm">
            {messages.signedIn.saving}
          </Text>
        )}
      </div>
      <Menu
        label={m.name}
        trigger={
          <Button
            variant="icon"
            aria-label={m.name}
            className="rounded-full bg-accent-2-soft uppercase"
          >
            {email.slice(0, 1)}
          </Button>
        }
      >
        <MenuLabel>
          <Text weight="semibold">{email}</Text>
          <Text tone="muted" size="sm">
            {syncText(sync)}
          </Text>
        </MenuLabel>
        <MenuItem onSelect={onSettings}>
          <Settings aria-hidden="true" className="size-5" />
          {messages.settings.title}
        </MenuItem>
        <MenuItem onSelect={onAgents}>
          <Bot aria-hidden="true" className="size-5" />
          {m.agents}
        </MenuItem>
        {onInstall && (
          <MenuItem onSelect={onInstall}>
            <Download aria-hidden="true" className="size-5" />
            {messages.account.install}
          </MenuItem>
        )}
        <MenuLink href={HELP}>
          <CircleHelp aria-hidden="true" className="size-5" />
          {m.help} <span className="sr-only">{messages.nav.opensInNewTab}</span>
        </MenuLink>
        <MenuItem onSelect={onSignOut}>
          <LogOut aria-hidden="true" className="size-5" />
          {messages.signedIn.signOut}
        </MenuItem>
      </Menu>
    </div>
  );
}
