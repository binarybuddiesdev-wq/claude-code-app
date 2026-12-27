import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { App } from "../../src/renderer/app/App";
import { createAppStore } from "../../src/renderer/stores/app-store";
import type { ChatEvent } from "../../src/shared/chat";
import { FakeApi } from "../fakes/fake-api";

// jsdom computes no layout and has no media queries.
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
window.matchMedia = (query) =>
  Object.assign(new EventTarget(), {
    matches: true,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
  });

afterEach(cleanup);

const made: ChatEvent = {
  kind: "made_files",
  files: [
    {
      attachmentId: "a1",
      name: "Cart discount.pptx",
      kind: "file",
      size: 10,
      isPreviewable: true,
    },
    { attachmentId: "a2", name: "prices.xlsx", kind: "file", size: 10 },
    {
      attachmentId: "a3",
      name: "note.csv",
      kind: "file",
      size: 10,
      isPreviewable: true,
    },
  ],
};

async function chatting() {
  const api = new FakeApi();
  const user = userEvent.setup();
  const store = createAppStore(api, (flush) => {
    flush();
  });
  render(<App store={store} />);
  await act(() => store.start());
  await user.type(screen.getByRole("textbox"), "go{Enter}");
  act(() => {
    api.emit({ kind: "user_message", text: "go" });
    api.emit(made);
  });
  const files = screen.getByRole("region", { name: "Files made" });
  return { api, user, files };
}

describe("files Claude made (F41)", () => {
  it("shows a card for each with its name and kind", async () => {
    const { files } = await chatting();

    expect(files.textContent).toContain("Cart discount");
    expect(files.textContent).toContain("Presentation · PPTX");
    expect(files.textContent).toContain("Spreadsheet · XLSX");
  });

  it("saves a copy and shows the file in its folder", async () => {
    const { api, user, files } = await chatting();

    await user.click(
      within(files).getByRole("button", { name: "Save prices.xlsx as" }),
    );
    await user.click(
      within(files).getByRole("button", { name: "More for prices.xlsx" }),
    );
    await user.click(
      screen.getByRole("menuitem", { name: "Show in Explorer" }),
    );

    expect(api.calls).toContain("attachments.save a2");
    expect(api.calls).toContain("attachments.reveal a2");
  });

  it("shows the newest file in a panel by itself, keeping the keyboard", async () => {
    await chatting();

    const panel = screen.getByRole("complementary", { name: "File preview" });
    expect(panel.textContent).toContain("Cart discount.pptx");
    expect(panel.contains(document.activeElement)).toBe(false);
  });

  it("closes the panel, and a card opens it again with its file", async () => {
    const { user, files } = await chatting();

    await user.click(screen.getByRole("button", { name: "Close preview" }));
    expect(screen.queryByRole("complementary")).toBeNull();
    await user.click(
      within(files).getByRole("button", { name: "Preview note.csv" }),
    );

    const panel = screen.getByRole("complementary", { name: "File preview" });
    expect(panel.textContent).toContain("note.csv");
  });

  it("opens the file in its program, from the card and the panel", async () => {
    const { api, user, files } = await chatting();

    await user.click(
      within(files).getByRole("button", {
        name: "Open in Excel: prices.xlsx",
      }),
    );
    const panel = screen.getByRole("complementary", { name: "File preview" });
    await user.click(
      within(panel).getByRole("button", { name: /^Open in PowerPoint/ }),
    );

    expect(api.calls).toContain("attachments.open a2");
    expect(api.calls).toContain("attachments.open a1");
  });

  it("says when the file could not be opened", async () => {
    const { api, user, files } = await chatting();
    api.openResult = {
      ok: false,
      error: { code: "OPEN_FAILED", message: "" },
    };

    await user.click(
      within(files).getByRole("button", { name: "Open in Excel: note.csv" }),
    );

    expect(within(files).getByRole("alert").textContent).toContain(
      "could not open",
    );
  });
});
