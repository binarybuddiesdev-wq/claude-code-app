import type {
  MessageBoxOptions,
  MessageBoxReturnValue,
  OpenDialogOptions,
  OpenDialogReturnValue,
  SaveDialogOptions,
  SaveDialogReturnValue,
} from "electron";
import type { Dialogs } from "../ports";

/** Electron's `dialog`, each question with or without the window it belongs to. */
export interface DialogHost<Window> {
  showOpenDialog(options: OpenDialogOptions): Promise<OpenDialogReturnValue>;
  showOpenDialog(
    window: Window,
    options: OpenDialogOptions,
  ): Promise<OpenDialogReturnValue>;
  showSaveDialog(options: SaveDialogOptions): Promise<SaveDialogReturnValue>;
  showSaveDialog(
    window: Window,
    options: SaveDialogOptions,
  ): Promise<SaveDialogReturnValue>;
  showMessageBox(options: MessageBoxOptions): Promise<MessageBoxReturnValue>;
  showMessageBox(
    window: Window,
    options: MessageBoxOptions,
  ): Promise<MessageBoxReturnValue>;
}

/** `owner` is the window a question belongs to, so it cannot be hidden behind it. */
export function createDialogs<Window>(
  dialog: DialogHost<Window>,
  owner: () => Window | null,
): Dialogs {
  const open = (options: OpenDialogOptions) => {
    const window = owner();
    return window === null
      ? dialog.showOpenDialog(options)
      : dialog.showOpenDialog(window, options);
  };
  return {
    async pickFiles() {
      const { canceled, filePaths } = await open({
        properties: ["openFile", "multiSelections"],
      });
      return canceled ? [] : filePaths;
    },
    async pickFolder(startAt) {
      const { canceled, filePaths } = await open({
        properties: ["openDirectory"],
        ...(startAt === undefined ? {} : { defaultPath: startAt }),
      });
      return canceled ? null : (filePaths[0] ?? null);
    },
    async pickSaveTarget(name) {
      const window = owner();
      const options = { defaultPath: name };
      const { canceled, filePath } = await (window === null
        ? dialog.showSaveDialog(options)
        : dialog.showSaveDialog(window, options));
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
