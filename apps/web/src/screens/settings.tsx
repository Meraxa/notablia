import { useState } from "react";
import { Card } from "@/components/card";
import { Heading } from "@/components/heading";
import { ProgressCard } from "@/components/progress-card";
import { Screen } from "@/components/screen";
import { Stepper } from "@/components/stepper";
import { Text } from "@/components/text";
import { SETTINGS, type SettingName, type Settings as SettingValues } from "@/lib/settings";
import { messages } from "@/messages/en";

type SettingsProps = {
  /** The settings on this device; undefined while they load. */
  settings: SettingValues | undefined;
  onSettingChange: (name: SettingName, value: number) => void;
  /** Says that changes reach the account once back online (SET-4). */
  offline: boolean;
  /** Saves the user's progress as a file; rejects when it can't be made (PROG-1). */
  onDownloadProgress: () => Promise<void>;
};

/** **Settings** in the panel: the settings, saved as they change (SET-6), and the copy of the user's progress (PROG-1). */
export function Settings({
  settings,
  onSettingChange,
  offline,
  onDownloadProgress,
}: SettingsProps) {
  const [file, setFile] = useState<"idle" | "preparing" | "failed">("idle");
  const m = messages.settings;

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
    <Screen title={m.title}>
      <Card>
        <Heading>{m.learning}</Heading>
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
    </Screen>
  );
}
