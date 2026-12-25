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

/** Whether large downloads should wait: on a mobile connection, or when the browser asks to save data. */
export function savesData(): boolean {
  const current = connection();
  return current?.saveData === true || current?.type === "cellular";
}

/** Calls `onChange` when the connection changes; returns how to stop. */
export function onConnectionChange(onChange: () => void): () => void {
  const current = connection();
  current?.addEventListener("change", onChange);
  return () => current?.removeEventListener("change", onChange);
}

/** Whether large downloads wait, kept current. */
export function useSavesData(): boolean {
  return useSyncExternalStore(onConnectionChange, savesData, () => false);
}
