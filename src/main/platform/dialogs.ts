import type { Dialog } from "electron";
import type { Dialogs } from "../ports";

export function createDialogs(dialog: Dialog): Dialogs {
  return {
    async pickFiles() {
      const { canceled, filePaths } = await dialog.showOpenDialog({
        properties: ["openFile", "multiSelections"],
      });
      return canceled ? [] : filePaths;
    },
    async pickFolder() {
      const { canceled, filePaths } = await dialog.showOpenDialog({
        properties: ["openDirectory"],
      });
      return canceled ? null : (filePaths[0] ?? null);
    },
  };
}
