import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountCard } from "@/components/account-card";
import { messages } from "@/messages/en";
import { useInstall, watchInstallOffer } from "./install";

let standalone = false;

beforeAll(() => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query === "(display-mode: standalone)" && standalone,
  }));
  watchInstallOffer();
});
beforeEach(() => {
  standalone = false;
});
afterEach(() => {
  // Leaves no offer behind for the next test.
  act(() => window.dispatchEvent(new Event("appinstalled")));
});

/** The browser's install offer, as Chrome and Edge send it. */
function offerInstall(outcome: "accepted" | "dismissed" = "accepted") {
  const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
    prompt: vi.fn().mockResolvedValue(undefined),
    userChoice: Promise.resolve({ outcome }),
  });
  act(() => window.dispatchEvent(event));
  return event;
}

function Screen() {
  return <AccountCard onInstall={useInstall()}>{null}</AccountCard>;
}
const installButton = () => screen.queryByRole("button", { name: messages.account.install });

describe("the Install button", () => {
  it("is hidden while the browser offers no installation (APP-3)", () => {
    render(<Screen />);
    expect(installButton()).toBeNull();
  });

  it("appears when the browser offers installation, and opens its dialog (APP-2)", async () => {
    render(<Screen />);
    const offer = offerInstall();
    expect(offer.defaultPrevented, "the browser shows no banner of its own").toBe(true);
    expect(offer.prompt).not.toHaveBeenCalled();

    await act(async () => fireEvent.click(installButton() as HTMLElement));
    expect(offer.prompt).toHaveBeenCalledOnce();
    expect(installButton(), "an offer opens one dialog").toBeNull();
  });

  it("disappears once the app is installed another way (APP-3)", () => {
    render(<Screen />);
    offerInstall();
    expect(installButton()).not.toBeNull();
    act(() => window.dispatchEvent(new Event("appinstalled")));
    expect(installButton()).toBeNull();
  });

  it("never appears in the installed app (APP-3)", () => {
    standalone = true;
    render(<Screen />);
    offerInstall();
    expect(installButton()).toBeNull();
  });
});
