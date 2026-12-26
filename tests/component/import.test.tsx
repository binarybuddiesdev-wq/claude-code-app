import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { App } from "../../src/renderer/app/App";
import { createAppStore } from "../../src/renderer/stores/app-store";
import { FakeApi } from "../fakes/fake-api";

const session = (sessionId: string, title: string, isTooLarge = false) => ({
  sessionId,
  title,
  folder: "C:\\work\\shop",
  updatedAt: "2026-12-01T10:00:00.000Z",
  isTooLarge,
});

// jsdom computes no layout.
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

async function open(api = new FakeApi()) {
  const user = userEvent.setup();
  const store = createAppStore(api, (flush) => {
    flush();
  });
  render(<App store={store} />);
  await act(() => store.start());
  return { api, store, user };
}

afterEach(() => {
  cleanup();
});

const importEntry = () =>
  screen.getByRole("button", { name: "Import Claude Code sessions" });

describe("importing terminal sessions (F34)", () => {
  it("asks for no session until the panel is opened", async () => {
    const { api, user } = await open();

    expect(api.calls.join()).not.toContain("sessions.");
    await user.click(importEntry());

    expect(api.calls).toContain("sessions.list");
    expect(
      await screen.findByText("There are no terminal sessions to import."),
    ).toBeTruthy();
  });

  it("searches, ticks what is shown and imports it", async () => {
    const api = new FakeApi();
    api.importable = [
      session("a", "Fix the cart"),
      session("b", "Read the logs"),
      session("c", "Huge one", true),
    ];
    const { user } = await open(api);
    await user.click(importEntry());
    const panel = await screen.findByRole("dialog");

    await user.type(await within(panel).findByRole("searchbox"), "the");
    await user.click(
      within(panel).getByRole("checkbox", { name: "Select all" }),
    );
    await user.click(within(panel).getByRole("button", { name: "Import 2" }));

    expect(api.calls).toContain("sessions.import a b");
    expect(await within(panel).findByText("Imported 2 sessions.")).toBeTruthy();
    await user.click(within(panel).getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does not let a file that is too large be ticked, and names failures", async () => {
    const api = new FakeApi();
    api.importable = [session("c", "Huge one", true), session("a", "Gone")];
    api.importReport = {
      imported: 0,
      failed: [{ title: "Gone", code: "NOT_FOUND" }],
    };
    const { user } = await open(api);
    await user.click(importEntry());

    expect(
      (
        await screen.findByRole<HTMLInputElement>("checkbox", {
          name: /Huge one/,
        })
      ).disabled,
    ).toBe(true);
    await user.click(screen.getByRole("checkbox", { name: /Gone/ }));
    await user.click(screen.getByRole("button", { name: "Import 1" }));

    expect(await screen.findByText(/^Gone:/)).toBeTruthy();
  });

  it("closes with Escape", async () => {
    const { user } = await open();
    await user.click(importEntry());
    await screen.findByText("There are no terminal sessions to import.");

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks for a folder, and its trust, before an imported chat goes on (S29)", async () => {
    const api = new FakeApi();
    api.saved = [
      {
        chatId: "one",
        title: "From the terminal",
        updatedAt: "2026-12-01T10:00:00.000Z",
        createdAt: "2026-12-01T10:00:00.000Z",
        isPinned: false,
        isArchived: false,
        isUnread: false,
        isScheduled: false,
        isImported: true,
        projectId: null,
        sectionId: null,
      },
    ];
    api.opened = {
      title: "From the terminal",
      folderId: null,
      events: [{ kind: "user_message", text: "old message" }],
      status: "idle",
      mode: "auto",
      isReadOnly: true,
      wantedFolder: "C:\\old\\place",
    };
    api.chosenFolder = {
      folderId: "f1",
      name: "place",
      path: "C:\\new\\place",
      trusted: false,
    };
    const { store, user } = await open(api);
    expect(
      screen.queryByRole("button", { name: "Import Claude Code sessions" }),
    ).toBeNull();

    act(() => {
      store.openChat("one");
    });
    await user.click(
      await screen.findByRole("button", { name: "Choose folder to continue" }),
    );
    expect(screen.queryByRole("textbox", { name: "Message" })).toBeNull();
    expect(api.calls.join()).not.toContain("chats.setFolder");
    await user.click(
      await screen.findByRole("button", { name: "Trust this folder" }),
    );

    expect(api.calls).toContain("folders.trust f1");
    expect(api.calls.join()).toContain("chats.setFolder one");
  });
});
