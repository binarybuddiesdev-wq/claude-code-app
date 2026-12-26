import { describe, expect, it, vi } from "vitest";
import { createDialogs } from "../../../../src/main/platform/dialogs";

const window = { id: 1 };
/** Any of Electron's dialog calls: only what it was called with matters here. */
type Shown<Answer> = (...args: unknown[]) => Promise<Answer>;

const electronDialog = () => ({
  showOpenDialog: vi.fn<Shown<{ canceled: boolean; filePaths: string[] }>>(() =>
    Promise.resolve({ canceled: false, filePaths: ["C:\\a"] }),
  ),
  showSaveDialog: vi.fn<Shown<{ canceled: boolean; filePath: string }>>(() =>
    Promise.resolve({ canceled: true, filePath: "" }),
  ),
  showMessageBox: vi.fn<Shown<{ response: number; checkboxChecked: boolean }>>(
    () => Promise.resolve({ response: 0, checkboxChecked: false }),
  ),
});

const ask = async (owner: typeof window | null) => {
  const dialog = electronDialog();
  const dialogs = createDialogs(dialog, () => owner);
  await dialogs.pickFiles();
  await dialogs.pickFolder();
  await dialogs.pickSaveTarget("a.json");
  return [
    ...dialog.showOpenDialog.mock.calls,
    ...dialog.showSaveDialog.mock.calls,
  ];
};

describe("file and folder dialogs", () => {
  it("belong to the window in front, so they cannot hide behind it", async () => {
    const calls = await ask(window);

    expect(calls).toHaveLength(3);
    for (const call of calls) expect(call[0]).toBe(window);
  });

  it("still open when there is no window", async () => {
    for (const call of await ask(null)) expect(call).toHaveLength(1);
  });
});
