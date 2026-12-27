import { SAMPLE_NOW, SAMPLE_TOKENS } from "@/components/access-tokens-card.sample";
import { Navigation } from "@/components/navigation";
import type { TokensState } from "@/lib/access-tokens";
import type { Settings } from "@/lib/settings";
import type { SyncLine } from "@/lib/sync";
import { Account } from "./account";

export default { title: "Screens / Account" };

const noop = () => {};
const defaults: Settings = { "new-per-day": 10, "quotes-per-day": 3, "session-size": 20 };

function story(props: {
  email?: string;
  onInstall?: (() => void) | null;
  settings?: Settings;
  offline?: boolean;
  sync?: SyncLine;
  tokens?: TokensState;
}) {
  const sync = props.sync ?? { kind: "saved" };
  return () => (
    <Navigation current="account" onSelect={noop}>
      <Account
        email={props.email ?? "you@gmail.com"}
        unsavedReviews={sync.kind === "saved" ? 0 : sync.count}
        sync={sync}
        onSaveProgress={() => Promise.resolve(true)}
        onSignOut={noop}
        onInstall={props.onInstall ?? null}
        settings={props.settings ?? defaults}
        onSettingChange={noop}
        offline={props.offline ?? false}
        onDownloadProgress={() => Promise.resolve()}
        tokens={
          props.tokens ??
          (props.offline ? { kind: "offline" } : { kind: "ready", tokens: SAMPLE_TOKENS })
        }
        tokensNotice={null}
        now={SAMPLE_NOW}
        onCreateToken={noop}
        onRevokeToken={noop}
      />
    </Navigation>
  );
}

/** The account, the default settings and three access tokens (ACC-6, SET-1, MCP-1). */
export const Default = story({});

/** No access tokens yet (MCP-1). */
export const WithoutTokens = story({ tokens: { kind: "ready", tokens: [] } });

export const LongAddress = story({ email: "a.rather.long.name.for.an.address@googlemail.com" });

/** The browser offers installation (APP-2). */
export const Installable = story({ onInstall: noop });

/** Settings at the ends of their ranges: − or + is off. */
export const SettingsAtLimits = story({
  settings: { "new-per-day": 0, "quotes-per-day": 10, "session-size": 5 },
});

/** Offline, changes reach the account later (SET-4), and so do reviews (SYNC-11); tokens need a connection (MCP-8). */
export const Offline = story({ offline: true, sync: { kind: "offline", count: 12 } });

/** A sync is uploading reviews (SYNC-11). */
export const Saving = story({ sync: { kind: "saving", count: 12 } });

/** One review couldn't be saved; the app tries again (SYNC-11). */
export const SaveFailed = story({ sync: { kind: "failed", count: 1 } });

/** The account can't read two reviews; everything else is saved (SYNC-11, SYNC-13). */
export const SetAside = story({ sync: { kind: "setAside", count: 2 } });
