import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { messages } from "@/messages/en";
import { Settings } from "./settings";

const settings = { "new-per-day": 10, "quotes-per-day": 0, "session-size": 100 };

describe("Settings", () => {
  function renderSettings(onSettingChange = vi.fn(), offline = false) {
    render(
      <Settings
        settings={settings}
        onSettingChange={onSettingChange}
        offline={offline}
        onDownloadProgress={async () => {}}
      />,
    );
    return onSettingChange;
  }

  it("changes a setting by one with − and + (SET-6)", () => {
    const onSettingChange = renderSettings();
    const m = messages.settings["new-per-day"];
    fireEvent.click(screen.getByRole("button", { name: m.more }));
    expect(onSettingChange).toHaveBeenLastCalledWith("new-per-day", 11);
    fireEvent.click(screen.getByRole("button", { name: m.less }));
    expect(onSettingChange).toHaveBeenLastCalledWith("new-per-day", 9);
  });

  it("can't leave a setting's range (SET-1)", () => {
    renderSettings();
    const less = screen.getByRole("button", { name: messages.settings["quotes-per-day"].less });
    const more = screen.getByRole("button", { name: messages.settings["session-size"].more });
    expect((less as HTMLButtonElement).disabled).toBe(true);
    expect((more as HTMLButtonElement).disabled).toBe(true);
  });

  it("says that changes reach the account once back online (SET-4)", () => {
    renderSettings(vi.fn(), true);
    expect(screen.getByText(messages.settings.offline)).toBeDefined();
  });
});

it("PROG-1: prevents a second download while preparing and lets the user retry a failed file", async () => {
  const p = messages.progress;
  let reject!: (reason: Error) => void;
  const download = vi
    .fn<() => Promise<void>>()
    .mockImplementationOnce(
      () =>
        new Promise((_, no) => {
          reject = no;
        }),
    )
    .mockResolvedValueOnce(undefined);
  render(
    <Settings
      settings={settings}
      onSettingChange={() => {}}
      offline={false}
      onDownloadProgress={download}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: p.download }));
  fireEvent.click(screen.getByRole("button", { name: p.preparing }));
  expect(download).toHaveBeenCalledOnce();
  await act(async () => reject(new Error("unreadable")));
  screen.getByText(p.failed);
  fireEvent.click(screen.getByRole("button", { name: p.download }));
  await screen.findByRole("button", { name: p.download });
  expect(download).toHaveBeenCalledTimes(2);
  expect(screen.queryByText(p.failed)).toBeNull();
});
