import { describe, expect, it, vi } from "vitest";
import { ChatWindows } from "../../../../src/main/platform/chat-windows";

function fakeWindow() {
  let onClosed = () => {};
  const window = {
    webContents: { mainFrame: {}, send: vi.fn() },
    isMinimized: () => true,
    restore: vi.fn(),
    show: vi.fn(),
    focus: vi.fn(),
    close: vi.fn(() => {
      onClosed();
    }),
    on: (_event: "closed", listener: () => void) => {
      onClosed = listener;
    },
  };
  return window;
}

describe("chat windows (F29)", () => {
  function setup() {
    const create = vi.fn<(chatId: string) => ReturnType<typeof fakeWindow>>(
      () => fakeWindow(),
    );
    const closed = vi.fn();
    return { create, closed, windows: new ChatWindows(create, closed) };
  }

  it("keeps one window per chat and brings it forward", () => {
    const { create, windows } = setup();

    windows.open("a");
    windows.open("a");
    windows.open("b");

    expect(create.mock.calls).toEqual([["a"], ["b"]]);
    expect(windows.all()[0]?.restore).toHaveBeenCalled();
    expect(windows.all()[0]?.focus).toHaveBeenCalled();
  });

  it("says which chat's window closed, and closes them all (S23)", () => {
    const { closed, windows } = setup();
    windows.open("a");
    windows.open("b");

    windows.closeAll();

    expect(closed.mock.calls).toEqual([["a"], ["b"]]);
    expect(windows.all()).toEqual([]);
  });
});
