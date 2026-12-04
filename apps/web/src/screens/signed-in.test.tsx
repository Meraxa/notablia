import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { messages } from "@/messages/en";
import { SignedIn } from "./signed-in";

const signOutButton = () => screen.getByRole("button", { name: messages.signedIn.signOut });

describe("SignedIn", () => {
  it("signs out at once without unsaved reviews (ACC-11)", () => {
    const onSignOut = vi.fn();
    render(
      <SignedIn email="you@gmail.com" unsavedReviews={0} onSignOut={onSignOut} onInstall={null} />,
    );
    fireEvent.click(signOutButton());
    expect(onSignOut).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("asks first with unsaved reviews, and Cancel keeps the device signed in (ACC-11)", () => {
    const onSignOut = vi.fn();
    render(
      <SignedIn email="you@gmail.com" unsavedReviews={3} onSignOut={onSignOut} onInstall={null} />,
    );
    fireEvent.click(signOutButton());
    expect(screen.getByRole("alertdialog").textContent).toContain(messages.signOutWarning.body(3));
    fireEvent.click(screen.getByRole("button", { name: messages.dialog.cancel }));
    expect(onSignOut).not.toHaveBeenCalled();
  });

  it("signs out when the user confirms (ACC-11)", () => {
    const onSignOut = vi.fn();
    render(
      <SignedIn email="you@gmail.com" unsavedReviews={1} onSignOut={onSignOut} onInstall={null} />,
    );
    fireEvent.click(signOutButton());
    fireEvent.click(screen.getByRole("button", { name: messages.signOutWarning.confirm }));
    expect(onSignOut).toHaveBeenCalledOnce();
  });
});
