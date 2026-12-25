import type { BrowserWindow, Dialog, MessageBoxOptions } from "electron";
import type { Dialogs } from "../ports";

/** `owner` is the window a question belongs to, so it cannot be hidden behind it. */
export function createDialogs(
  dialog: Dialog,
  owner: () => BrowserWindow | null,
): Dialogs {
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
    async pickSaveTarget(name) {
      const { canceled, filePath } = await dialog.showSaveDialog({
        defaultPath: name,
      });
      return canceled || filePath === "" ? null : filePath;
    },
    async confirm({ message, detail, action }) {
      // Enter and Escape both say no.
      const question: MessageBoxOptions = {
        type: "warning",
        message,
        detail,
        buttons: [action, "Cancel"],
        defaultId: 1,
        cancelId: 1,
        noLink: true,
      };
      const window = owner();
      const { response } = await (window === null
        ? dialog.showMessageBox(question)
        : dialog.showMessageBox(window, question));
      return response === 0;
    },
  };
}
