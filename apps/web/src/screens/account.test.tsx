import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { messages } from "@/messages/en";
import { Account } from "./account";

const signOutButton = () => screen.getByRole("button", { name: messages.signedIn.signOut });
const settings = { "new-per-day": 10, "quotes-per-day": 0, "session-size": 100 };

function renderAccount(props: Partial<ComponentProps<typeof Account>> = {}) {
  const onSignOut = vi.fn();
  const onSaveProgress = vi.fn(() => Promise.resolve(true));
  render(
    <Account
      email="you@gmail.com"
      unsavedReviews={0}
      sync={{ kind: "saved" }}
      onSaveProgress={onSaveProgress}
      onSignOut={onSignOut}
      onInstall={null}
      settings={settings}
      onSettingChange={() => {}}
      offline={false}
      onDownloadProgress={() => Promise.resolve()}
      tokens={{ kind: "ready", tokens: [] }}
      tokensNotice={null}
      now={new Date()}
      onCreateToken={() => {}}
      onRevokeToken={() => {}}
      {...props}
    />,
  );
  return { onSignOut, onSaveProgress, ...props };
}

describe("Account", () => {
  it("signs out at once without unsaved reviews (ACC-11)", () => {
    const { onSignOut, onSaveProgress } = renderAccount();
    fireEvent.click(signOutButton());
    expect(onSignOut).toHaveBeenCalledOnce();
    expect(onSaveProgress).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("saves unsaved reviews first, says so, and then signs out without asking (ACC-11)", async () => {
    let save: (saved: boolean) => void = () => {};
    const onSaveProgress = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          save = resolve;
        }),
    );
    const { onSignOut } = renderAccount({ unsavedReviews: 3, onSaveProgress });
    fireEvent.click(signOutButton());
    const saving = screen.getByRole("button", { name: messages.signedIn.saving });
    expect(saving.getAttribute("aria-disabled")).toBe("true");
    // It keeps the focus while it is busy, and another press does nothing (DS-12).
    fireEvent.click(saving);
    expect(onSaveProgress).toHaveBeenCalledOnce();
    expect(onSignOut).not.toHaveBeenCalled();
    await act(async () => save(true));
    expect(onSignOut).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("asks when saving fails, and Cancel keeps the device signed in (ACC-11)", async () => {
    const onSaveProgress = vi.fn(() => Promise.resolve(false));
    const { onSignOut } = renderAccount({ unsavedReviews: 3, onSaveProgress });
    fireEvent.click(signOutButton());
    expect((await screen.findByRole("alertdialog")).textContent).toContain(
      messages.signOutWarning.body(3),
    );
    fireEvent.click(screen.getByRole("button", { name: messages.dialog.cancel }));
    expect(onSignOut).not.toHaveBeenCalled();
    expect(signOutButton().getAttribute("aria-disabled")).toBe("false");
  });

  it("signs out when the user confirms (ACC-11)", async () => {
    const onSaveProgress = vi.fn(() => Promise.resolve(false));
    const { onSignOut } = renderAccount({ unsavedReviews: 1, onSaveProgress });
    fireEvent.click(signOutButton());
    fireEvent.click(await screen.findByRole("button", { name: messages.signOutWarning.confirm }));
    expect(onSignOut).toHaveBeenCalledOnce();
  });
});

describe("SYNC-11: the status line", () => {
  it.each([
    [{ kind: "saved" } as const, messages.sync.saved],
    [{ kind: "saving", count: 12 } as const, messages.sync.saving(12)],
    [{ kind: "offline", count: 12 } as const, messages.sync.offline(12)],
    [{ kind: "failed", count: 1 } as const, messages.sync.failed(1)],
    [{ kind: "setAside", count: 2 } as const, messages.sync.setAside(2)],
  ])("says where the progress stands: %o", (sync, text) => {
    renderAccount({ sync });
    expect(screen.getByText(text).closest('[role="status"]')).not.toBeNull();
  });

  it("counts a review in words", () => {
    expect(messages.sync.saving(12)).toBe("Saving 12 reviews to your account…");
    expect(messages.sync.failed(1)).toBe(
      "1 review couldn't be saved to your account yet. notablia tries again in a few minutes.",
    );
    expect(messages.sync.offline(12)).toBe(
      "You're offline. 12 reviews will be saved to your account when you're back online.",
    );
    expect(messages.sync.setAside(1)).toBe(
      "1 review can't be saved to your account. It counts only on this device.",
    );
    expect(messages.sync.setAside(2)).toBe(
      "2 reviews can't be saved to your account. They count only on this device.",
    );
  });
});

describe("Settings", () => {
  function renderSettings(onSettingChange = vi.fn(), offline = false) {
    renderAccount({ onSettingChange, offline });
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
