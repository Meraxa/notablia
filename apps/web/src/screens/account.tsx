import { useState } from "react";
import { Card } from "@/components/card";
import { Heading } from "@/components/heading";
import { Screen } from "@/components/screen";
import { SignOutWarning } from "@/components/sign-out-warning";
import { Stepper } from "@/components/stepper";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { SETTINGS, type SettingName, type Settings } from "@/lib/settings";
import { messages } from "@/messages/en";

type AccountProps = {
  email: string;
  /** Reviews and feedback on this device that haven't reached the account yet (ACC-11). */
  unsavedReviews: number;
  onSignOut: () => void;
  /** Opens the browser's install dialog; null without an offer (APP-2, APP-3). */
  onInstall: (() => void) | null;
  /** The settings on this device; undefined while they load. */
  settings: Settings | undefined;
  onSettingChange: (name: SettingName, value: number) => void;
  /** Says that changes reach the account once back online (SET-4). */
  offline: boolean;
};

/**
 * The Account screen: the account's email address and a sign-out button
 * (ACC-6), which asks first when unsaved reviews would be lost (ACC-11), the
 * Install button (APP-2), and the settings, saved as they change (SET-6).
 */
export function Account({
  email,
  unsavedReviews,
  onSignOut,
  onInstall,
  settings,
  onSettingChange,
  offline,
}: AccountProps) {
  const [warning, setWarning] = useState(false);
  const m = messages.settings;
  return (
    <Screen title={messages.nav.account}>
      <Card>
        <Heading hidden>{messages.nav.account}</Heading>
        <div className="grid gap-1">
          <Text tone="muted">{messages.signedIn.signedInAs}</Text>
          <Text weight="semibold">{email}</Text>
        </div>
        <Button
          className="w-full"
          onClick={() => (unsavedReviews > 0 ? setWarning(true) : onSignOut())}
        >
          {messages.signedIn.signOut}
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
    </Screen>
  );
}
