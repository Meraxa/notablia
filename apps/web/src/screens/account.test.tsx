import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { messages } from "@/messages/en";
import { Account } from "./account";

const signOutButton = () => screen.getByRole("button", { name: messages.signedIn.signOut });
const settings = { "new-per-day": 10, "quotes-per-day": 0, "session-size": 100 };

describe("Account", () => {
  it("signs out at once without unsaved reviews (ACC-11)", () => {
    const onSignOut = vi.fn();
    render(
      <Account
        email="you@gmail.com"
        unsavedReviews={0}
        onSignOut={onSignOut}
        onInstall={null}
        settings={settings}
        onSettingChange={() => {}}
        offline={false}
      />,
    );
    fireEvent.click(signOutButton());
    expect(onSignOut).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("asks first with unsaved reviews, and Cancel keeps the device signed in (ACC-11)", () => {
    const onSignOut = vi.fn();
    render(
      <Account
        email="you@gmail.com"
        unsavedReviews={3}
        onSignOut={onSignOut}
        onInstall={null}
        settings={settings}
        onSettingChange={() => {}}
        offline={false}
      />,
    );
    fireEvent.click(signOutButton());
    expect(screen.getByRole("alertdialog").textContent).toContain(messages.signOutWarning.body(3));
    fireEvent.click(screen.getByRole("button", { name: messages.dialog.cancel }));
    expect(onSignOut).not.toHaveBeenCalled();
  });

  it("signs out when the user confirms (ACC-11)", () => {
    const onSignOut = vi.fn();
    render(
      <Account
        email="you@gmail.com"
        unsavedReviews={1}
        onSignOut={onSignOut}
        onInstall={null}
        settings={settings}
        onSettingChange={() => {}}
        offline={false}
      />,
    );
    fireEvent.click(signOutButton());
    fireEvent.click(screen.getByRole("button", { name: messages.signOutWarning.confirm }));
    expect(onSignOut).toHaveBeenCalledOnce();
  });
});

describe("Settings", () => {
  function renderSettings(onSettingChange = vi.fn(), offline = false) {
    render(
      <Account
        email="you@gmail.com"
        unsavedReviews={0}
        onSignOut={() => {}}
        onInstall={null}
        settings={settings}
        onSettingChange={onSettingChange}
        offline={offline}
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
