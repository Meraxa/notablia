import { Navigation } from "@/components/navigation";
import type { Settings } from "@/lib/settings";
import { Account } from "./account";

export default { title: "Screens / Account" };

const noop = () => {};
const defaults: Settings = { "new-per-day": 10, "quotes-per-day": 3, "session-size": 20 };

function story(props: {
  email?: string;
  onInstall?: (() => void) | null;
  settings?: Settings;
  offline?: boolean;
}) {
  return () => (
    <Navigation current="account" onSelect={noop}>
      <Account
        email={props.email ?? "you@gmail.com"}
        unsavedReviews={0}
        onSignOut={noop}
        onInstall={props.onInstall ?? null}
        settings={props.settings ?? defaults}
        onSettingChange={noop}
        offline={props.offline ?? false}
      />
    </Navigation>
  );
}

/** The account and the default settings (ACC-6, SET-1). */
export const Default = story({});

export const LongAddress = story({ email: "a.rather.long.name.for.an.address@googlemail.com" });

/** The browser offers installation (APP-2). */
export const Installable = story({ onInstall: noop });

/** Settings at the ends of their ranges: − or + is off. */
export const SettingsAtLimits = story({
  settings: { "new-per-day": 0, "quotes-per-day": 10, "session-size": 5 },
});

/** Offline, changes reach the account later (SET-4). */
export const Offline = story({ offline: true });
