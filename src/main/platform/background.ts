import type { Preferences } from "../../shared/preferences";

export const QUICK_ENTRY_KEYS = "Control+Alt+Space";

/** What Windows is asked for while the window may be put away. */
export interface BackgroundHost {
  /** Puts the icon in the system tray; the result takes it out again. */
  addTrayIcon(): () => void;
  /** False when another app already holds the keys. */
  registerShortcut(keys: string, run: () => void): boolean;
  unregisterShortcut(keys: string): void;
}

export function createBackground(host: BackgroundHost, show: () => void) {
  let removeTray: (() => void) | undefined;
  let isRegistered = false;
  return {
    apply(wanted: Pick<Preferences, "isKeptInTray" | "isQuickEntry">): void {
      if (wanted.isKeptInTray) removeTray ??= host.addTrayIcon();
      else {
        removeTray?.();
        removeTray = undefined;
      }
      if (wanted.isQuickEntry === isRegistered) return;
      if (wanted.isQuickEntry) {
        isRegistered = host.registerShortcut(QUICK_ENTRY_KEYS, show);
      } else {
        host.unregisterShortcut(QUICK_ENTRY_KEYS);
        isRegistered = false;
      }
    },
  };
}
