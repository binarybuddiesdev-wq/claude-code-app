import { describe, expect, it, vi } from "vitest";
import {
  createBackground,
  QUICK_ENTRY_KEYS,
} from "../../../../src/main/platform/background";

const setUp = (isFree = true) => {
  const remove = vi.fn();
  const host = {
    addTrayIcon: vi.fn(() => remove),
    registerShortcut: vi.fn(() => isFree),
    unregisterShortcut: vi.fn(),
  };
  return { host, remove, background: createBackground(host, vi.fn()) };
};
const off = { isKeptInTray: false, isQuickEntry: false };
const on = { isKeptInTray: true, isQuickEntry: true };

describe("tray and quick entry (F30)", () => {
  it("adds each once and takes them out again", () => {
    const { host, remove, background } = setUp();

    background.apply(on);
    background.apply(on);
    background.apply(off);

    expect(host.addTrayIcon).toHaveBeenCalledTimes(1);
    expect(host.registerShortcut).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(host.unregisterShortcut).toHaveBeenCalledWith(QUICK_ENTRY_KEYS);
  });

  it("asks again for keys another app held", () => {
    const { host, background } = setUp(false);

    background.apply(on);
    background.apply(on);

    expect(host.registerShortcut).toHaveBeenCalledTimes(2);
  });
});
