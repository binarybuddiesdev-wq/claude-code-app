import type { Clipboard, Shell as ElectronShell } from "electron";
import type { Shell } from "../ports";

export function createShell(shell: ElectronShell, clipboard: Clipboard): Shell {
  return {
    openFolder: async (path) => {
      await shell.openPath(path);
    },
    copyText: async (text) => {
      await clipboard.writeText(text);
    },
    openExternal: (url) => shell.openExternal(url.href),
  };
}
