/** Whether the device is a Mac, whose system takes Control+Return for itself (SCH-29). */
export function isMac(): boolean {
  // Deprecated, but the only one that Safari and Firefox have, too.
  return /^Mac/.test(navigator.platform);
}
