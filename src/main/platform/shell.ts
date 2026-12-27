import { existsSync } from "node:fs";
import { dirname } from "node:path";
import type { Clipboard, Shell as ElectronShell } from "electron";
import type { Shell } from "../ports";

export function createShell(shell: ElectronShell, clipboard: Clipboard): Shell {
  return {
    openFolder: async (path) => {
      await shell.openPath(path);
    },
    openFile: async (path) => (await shell.openPath(path)) === "",
    // Existence only: the file's content is never opened here.
    showFile: async (path) => {
      if (existsSync(path)) shell.showItemInFolder(path);
      else await shell.openPath(dirname(path));
    },
    trashFile: async (path) => {
      try {
        await shell.trashItem(path);
        return true;
      } catch {
        return false;
      }
    },
    copyText: async (text) => {
      await clipboard.writeText(text);
    },
    openExternal: (url) => shell.openExternal(url.href),
  };
}
