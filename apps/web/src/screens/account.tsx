import { useState } from "react";
import { AccessTokensCard } from "@/components/access-tokens-card";
import { Card } from "@/components/card";
import { Heading } from "@/components/heading";
import { ProgressCard } from "@/components/progress-card";
import { Screen } from "@/components/screen";
import { SignOutWarning } from "@/components/sign-out-warning";
import { Stepper } from "@/components/stepper";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import type { AccessToken, TokensState } from "@/lib/access-tokens";
import { SETTINGS, type SettingName, type Settings } from "@/lib/settings";
import type { SyncLine } from "@/lib/sync";
import { messages } from "@/messages/en";

type AccountProps = {
  email: string;
  /** Reviews and feedback on this device that haven't reached the account yet (ACC-11). */
  unsavedReviews: number;
  /** Where this device's progress stands (SYNC-11). */
  sync: SyncLine;
  /** Saves the unsaved reviews before signing out; resolves to whether all are saved (ACC-11). */
  onSaveProgress: () => Promise<boolean>;
  onSignOut: () => void;
  /** Opens the browser's install dialog; null without an offer (APP-2, APP-3). */
  onInstall: (() => void) | null;
  /** The settings on this device; undefined while they load. */
  settings: Settings | undefined;
  onSettingChange: (name: SettingName, value: number) => void;
  /** Says that changes reach the account once back online (SET-4). */
  offline: boolean;
  /** Saves the user's progress as a file; rejects when it can't be made (PROG-1). */
  onDownloadProgress: () => Promise<void>;
  /** The access tokens, read each time the screen opens (MCP-8). */
  tokens: TokensState;
  /** What just happened to a token, such as a revoke (MCP-7). */
  tokensNotice: string | null;
  now: Date;
  onCreateToken: () => void;
  onRevokeToken: (token: AccessToken) => void;
};

/** The status line's text (SYNC-11). */
function syncText(line: SyncLine): string {
  const m = messages.sync;
  return line.kind === "saved" ? m.saved : m[line.kind](line.count);
}

/**
 * The Account screen: the account's email address, whether this device's
 * progress is saved to it (SYNC-11), and a sign-out button (ACC-6), which
 * saves unsaved reviews first and asks only when that fails (ACC-11), the
 * Install button (APP-2), the settings, saved as they change (SET-6), the
 * copy of the user's progress (PROG-1), and the access tokens for coding
 * agents (MCP-1).
 */
export function Account({
  email,
  unsavedReviews,
  sync,
  onSaveProgress,
  onSignOut,
  onInstall,
  settings,
  onSettingChange,
  offline,
  onDownloadProgress,
  tokens,
  tokensNotice,
  now,
  onCreateToken,
  onRevokeToken,
}: AccountProps) {
  const [warning, setWarning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [file, setFile] = useState<"idle" | "preparing" | "failed">("idle");
  const m = messages.settings;

  async function signOut() {
    if (saving) return;
    if (unsavedReviews === 0) return onSignOut();
    setSaving(true);
    const saved = await onSaveProgress();
    setSaving(false);
    if (saved) onSignOut();
    else setWarning(true);
  }

  async function downloadProgress() {
    setFile("preparing");
    try {
      await onDownloadProgress();
      setFile("idle");
    } catch {
      setFile("failed");
    }
  }

  return (
    <Screen title={messages.nav.account}>
      <Card>
        <Heading hidden>{messages.nav.account}</Heading>
        <div className="grid gap-1">
          <Text tone="muted">{messages.signedIn.signedInAs}</Text>
          <Text weight="semibold">{email}</Text>
        </div>
        <div role="status">
          <Text tone="muted" size="sm">
            {syncText(sync)}
          </Text>
        </div>
        {/* Busy, not disabled: the button keeps the focus, and the warning gives it back on Cancel (DS-12). */}
        <Button className="w-full" aria-disabled={saving} onClick={() => void signOut()}>
          {saving ? messages.signedIn.saving : messages.signedIn.signOut}
        </Button>
        {onInstall && (
          <Button className="w-full" onClick={onInstall}>
            {messages.account.install}
          </Button>
        )}
        <SignOutWarning
          open={warning}
          onOpenChange={setWarning}
          unsavedReviews={unsavedReviews}
          onConfirm={onSignOut}
        />
      </Card>
      <Card>
        <Heading>{m.title}</Heading>
        {settings && (
          <div className="grid">
            {(Object.keys(SETTINGS) as SettingName[]).map((name) => (
              <Stepper
                key={name}
                label={m[name].label}
                hint={m[name].hint}
                value={settings[name]}
                min={SETTINGS[name].min}
                max={SETTINGS[name].max}
                lessLabel={m[name].less}
                moreLabel={m[name].more}
                onChange={(value) => onSettingChange(name, value)}
              />
            ))}
          </div>
        )}
        {offline && (
          <Text tone="muted" size="sm">
            {m.offline}
          </Text>
        )}
      </Card>
      <ProgressCard
        preparing={file === "preparing"}
        failed={file === "failed"}
        onDownload={() => void downloadProgress()}
      />
      <AccessTokensCard
        state={tokens}
        now={now}
        notice={tokensNotice}
        onCreate={onCreateToken}
        onRevoke={onRevokeToken}
      />
    </Screen>
  );
}
