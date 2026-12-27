import { InPanel } from "./in-panel.sample";
import { Settings } from "./settings";

export default { title: "Screens / Settings" };

const noop = () => {};

function story(settings: Parameters<typeof Settings>[0]["settings"], offline = false) {
  return () => (
    <InPanel>
      <Settings
        settings={settings}
        onSettingChange={noop}
        offline={offline}
        onDownloadProgress={() => Promise.resolve()}
      />
    </InPanel>
  );
}

const defaults = { "new-per-day": 10, "quotes-per-day": 3, "session-size": 20 };

/** The default settings (SET-1) and the copy of the user's progress (PROG-1). */
export const Default = story(defaults);

/** Settings at the ends of their ranges: − or + is off. */
export const AtLimits = story({ "new-per-day": 0, "quotes-per-day": 20, "session-size": 100 });

/** Offline: changes stay on the device until it is back online (SET-4). */
export const Offline = story(defaults, true);
