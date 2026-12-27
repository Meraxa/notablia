import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { messages } from "@/messages/en";
import { AccountMenu } from "./account-menu";

const trigger = () => screen.getByRole("button", { name: messages.accountMenu.name });
const signOutItem = () => screen.getByRole("button", { name: messages.signedIn.signOut });

function openMenu() {
  fireEvent.click(trigger());
  screen.getByRole("dialog", { name: messages.accountMenu.name });
}

function renderAccount(props: Partial<ComponentProps<typeof AccountMenu>> = {}) {
  const onSignOut = vi.fn();
  const onSaveProgress = vi.fn(() => Promise.resolve(true));
  const { unmount } = render(
    <AccountMenu
      email="you@gmail.com"
      unsavedReviews={0}
      sync={{ kind: "saved" }}
      onSaveProgress={onSaveProgress}
      onSignOut={onSignOut}
      onInstall={null}
      onSettings={() => {}}
      onAgents={() => {}}
      {...props}
    />,
  );
  openMenu();
  return { onSignOut, onSaveProgress, unmount, ...props };
}

describe("Account", () => {
  it("signs out at once without unsaved reviews (ACC-11)", async () => {
    const { onSignOut, onSaveProgress } = renderAccount();
    fireEvent.click(signOutItem());
    await waitFor(() => expect(onSignOut).toHaveBeenCalledOnce());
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
    fireEvent.click(signOutItem());
    const saving = await screen.findByRole("button", { name: messages.signedIn.saving });
    expect(saving.getAttribute("aria-disabled")).toBe("true");
    // It keeps the focus while it is busy, and another press does nothing (DS-12).
    expect(document.activeElement).toBe(saving);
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
    fireEvent.click(signOutItem());
    expect((await screen.findByRole("alertdialog")).textContent).toContain(
      messages.signOutWarning.body(3),
    );
    fireEvent.click(screen.getByRole("button", { name: messages.dialog.cancel }));
    expect(onSignOut).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    openMenu();
    expect(signOutItem().hasAttribute("aria-disabled")).toBe(false);
  });

  it("signs out when the user confirms (ACC-11)", async () => {
    const onSaveProgress = vi.fn(() => Promise.resolve(false));
    const { onSignOut } = renderAccount({ unsavedReviews: 1, onSaveProgress });
    fireEvent.click(signOutItem());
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
    within(screen.getByRole("dialog", { name: messages.accountMenu.name })).getByText(text);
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

describe("APP-2: installing", () => {
  it("offers Install only when the browser offers it and opens the install dialog", async () => {
    const { unmount } = renderAccount();
    expect(screen.queryByRole("button", { name: messages.account.install })).toBeNull();
    unmount();

    const onInstall = vi.fn();
    renderAccount({ onInstall });
    fireEvent.click(screen.getByRole("button", { name: messages.account.install }));
    await waitFor(() => expect(onInstall).toHaveBeenCalledOnce());
  });
});
