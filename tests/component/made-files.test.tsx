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
    // No preview of a spreadsheet: it can only be saved or shown.
    expect(
      within(files).queryByRole("button", { name: "Preview prices.xlsx" }),
    ).toBeNull();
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

  it("opens a preview from the card", async () => {
    const { user, files } = await chatting();

    await user.click(
      within(files).getByRole("button", {
        name: "Preview Cart discount.pptx",
      }),
    );

    expect(screen.getByRole("dialog")).not.toBeNull();
  });
});
