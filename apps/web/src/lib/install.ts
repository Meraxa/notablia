import { useSyncExternalStore } from "react";

/** Chrome's and Edge's install offer (not in the DOM's types yet). */
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let offer: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function setOffer(next: InstallPromptEvent | null) {
  offer = next;
  for (const listener of listeners) listener();
}

/** True when the app runs installed, in its own window. */
function runsInstalled() {
  return window.matchMedia("(display-mode: standalone)").matches;
}

/**
 * Listens for the browser's install offer. Called once at start, before the
 * first render, because the browser can make the offer right after loading.
 */
export function watchInstallOffer() {
  window.addEventListener("beforeinstallprompt", (event) => {
    // Keeps the browser from showing its own install banner: the app never
    // opens the install dialog by itself (APP-3).
    event.preventDefault();
    if (!runsInstalled()) setOffer(event as InstallPromptEvent);
  });
  // Installed from the button, the browser's menu or the address bar (APP-3).
  window.addEventListener("appinstalled", () => setOffer(null));
}

/** Opens the browser's install dialog (APP-2). The browser allows one dialog per offer. */
async function install() {
  const current = offer;
  if (!current) return;
  setOffer(null);
  await current.prompt();
  await current.userChoice;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * The action behind the Install button, or null while the browser doesn't
 * offer installation (APP-2, APP-3).
 */
export function useInstall(): (() => void) | null {
  const current = useSyncExternalStore(subscribe, () => offer);
  return current ? () => void install() : null;
}
