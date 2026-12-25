import { useSyncExternalStore } from "react";

// What the browser says about the connection. Chrome on Android reports its
// type; other browsers don't, and count as not mobile (MEDIA-14).

/** The part of the Network Information API the app uses. */
interface Connection extends EventTarget {
  type?: string;
  saveData?: boolean;
}

function connection(): Connection | undefined {
  return (navigator as Navigator & { connection?: Connection }).connection;
}

/** Whether the device is on a mobile connection, as far as the browser says. */
function isMobile(): boolean {
  return connection()?.type === "cellular";
}

/** Whether large downloads should wait: on a mobile connection, or when the browser asks to save data. */
export function savesData(): boolean {
  return isMobile() || connection()?.saveData === true;
}

function onConnectionChange(onChange: () => void): () => void {
  const current = connection();
  current?.addEventListener("change", onChange);
  return () => current?.removeEventListener("change", onChange);
}

/** Whether the device is on a mobile connection, kept current. */
export function useMobile(): boolean {
  return useSyncExternalStore(onConnectionChange, isMobile, () => false);
}

/** Whether large downloads wait, kept current. */
export function useSavesData(): boolean {
  return useSyncExternalStore(onConnectionChange, savesData, () => false);
}
