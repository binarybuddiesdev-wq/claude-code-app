/** Messages written while Claude works (F35). */
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/renderer/app/App";
import { createAppStore } from "../../src/renderer/stores/app-store";
import type { ChatEvent } from "../../src/shared/chat";
import { err } from "../../src/shared/errors";
import { FakeApi } from "../fakes/fake-api";

const FIRST = "99999999-9999-4999-8999-999999999999";
const SECOND = "88888888-8888-4888-8888-888888888888";
const saved = (chatId: string, title: string) => ({
  chatId,
  title,
  updatedAt: "2026-01-01T00:00:00.000Z",
  createdAt: "2026-01-01T00:00:00.000Z",
  isPinned: false,
  isArchived: false,
  isUnread: false,
  sectionId: null,
  isScheduled: false,
  projectId: null,
});

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", (media: string) =>
    Object.assign(new EventTarget(), { matches: true, media }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** The first chat is open and Claude is replying in it. */
async function replying() {
  const api = new FakeApi();
  api.saved = [saved(FIRST, "First"), saved(SECOND, "Second")];
  api.opened = {
    ...api.opened,
    events: [{ kind: "user_message", text: "hello" }],
  };
  const user = userEvent.setup();
  const store = createAppStore(api, (flush) => {
    flush();
  });
  render(<App store={store} />);
  await act(() => store.start());
  await user.click(button("First"));
  const emit = (event: ChatEvent) =>
    act(async () => {
      api.emit(event, FIRST);
      await Promise.resolve();
    });
  await emit({ kind: "status", status: "responding" });
  return { api, user, emit };
}
const button = (name: string) => screen.getByRole("button", { name });
const box = () =>
  screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Message" });
const waiting = () => {
  const list = screen.queryByRole("list", { name: "Sent after this reply" });
  return list === null
    ? []
    : within(list)
        .getAllByRole("listitem")
        .map((item) => item.querySelector("span")?.textContent);
};
const sends = (api: FakeApi) =>
  api.calls.filter((call) => call.startsWith("chats.send"));
const DONE = { kind: "turn_end", outcome: "done" } as const;

describe("writing ahead (F35)", () => {
  it("holds messages while Claude works and sends one per reply", async () => {
    const { api, user, emit } = await replying();

    await user.type(box(), "one{Enter}");
    await user.type(box(), "two{Enter}");
    expect(waiting()).toEqual(["one", "two"]);
    expect(box().value).toBe("");
    expect(sends(api)).toEqual([]);

    await emit(DONE);
    expect(sends(api)).toEqual(["chats.send one"]);
    expect(waiting()).toEqual(["two"]);
    await emit(DONE);
    expect(sends(api)).toEqual(["chats.send one", "chats.send two"]);
    expect(api.sentTo).toEqual([FIRST, FIRST]);
  });

  it("sends to its own chat while another is shown", async () => {
    const { api, user, emit } = await replying();
    await user.type(box(), "later{Enter}");
    await user.click(button("Second"));
    expect(waiting()).toEqual([]);

    await emit(DONE);

    expect(api.sentTo).toEqual([FIRST]);
  });

  it("gives the text back after Stop and sends nothing", async () => {
    const { api, user, emit } = await replying();
    await user.type(box(), "one{Enter}");
    await user.type(box(), "two{Enter}");
    await user.type(box(), "three");

    await emit({ kind: "turn_end", outcome: "stopped" });

    expect(box().value).toBe("one\ntwo\nthree");
    expect(waiting()).toEqual([]);
    expect(sends(api)).toEqual([]);
  });

  it("gives the text back when it cannot be sent", async () => {
    const { api, user, emit } = await replying();
    await user.type(box(), "one{Enter}");
    api.sendResult = err("IO_ERROR", "no");

    await emit(DONE);

    expect(box().value).toBe("one");
  });

  it("can change or remove a waiting message", async () => {
    const { user } = await replying();
    await user.type(box(), "one{Enter}");
    await user.type(box(), "two{Enter}");

    await user.click(
      within(
        screen.getByRole("list", { name: "Sent after this reply" }),
      ).getAllByLabelText("Remove queued message")[0] ?? box(),
    );
    expect(waiting()).toEqual(["two"]);
    await user.click(button("Edit queued message"));

    expect(waiting()).toEqual([]);
    expect(box().value).toBe("two");
  });

  it("offers Send beside Stop only when there is something to send", async () => {
    const { user } = await replying();
    expect(button("Stop")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();

    await user.type(box(), "x");

    expect(button("Stop")).toBeDefined();
    await user.click(button("Send"));
    expect(waiting()).toEqual(["x"]);
  });
});

describe("files of waiting messages (F7, F31, F35)", () => {
  const FILE = "33333333-3333-4333-8333-333333333333";
  const attach = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(button("Add files or folder"));
    await user.click(screen.getByRole("menuitem", { name: /^Upload/ }));
  };
  const tiles = () =>
    screen.queryAllByRole("button", { name: "Remove notes.txt" });
  const removed = (api: FakeApi) =>
    api.calls.includes(`attachments.remove ${FILE}`);

  /** An incognito chat that is replying, with a file in a waiting message. */
  async function incognitoWaiting() {
    const api = new FakeApi();
    api.saved = [saved(SECOND, "Second")];
    const user = userEvent.setup();
    const store = createAppStore(api, (flush) => {
      flush();
    });
    render(<App store={store} />);
    await act(() => store.start());
    await user.click(button("Incognito chat"));
    await user.type(box(), "hello{Enter}");
    const made = api.createResult.ok ? api.createResult.value.chatId : "";
    await act(async () => {
      api.emit({ kind: "status", status: "responding" }, made);
      await Promise.resolve();
    });
    await attach(user);
    await user.type(box(), "one{Enter}");
    return { api, user };
  }

  it("gives the file back to an incognito chat's box", async () => {
    const { user } = await incognitoWaiting();

    await user.click(button("Edit queued message"));

    expect(box().value).toBe("one");
    expect(tiles()).toHaveLength(1);
  });

  it("removes it when the incognito chat is left", async () => {
    const { api, user } = await incognitoWaiting();

    await user.click(button("Second"));

    expect(removed(api)).toBe(true);
  });

  it("keeps the new-chat box's file through incognito and back", async () => {
    const api = new FakeApi();
    api.saved = [saved(SECOND, "Second")];
    const user = userEvent.setup();
    const store = createAppStore(api, (flush) => {
      flush();
    });
    render(<App store={store} />);
    await act(() => store.start());
    await attach(user);
    await user.click(button("Second"));
    await act(() => {
      store.toggleIncognito();
      return Promise.resolve();
    });
    await user.click(button("Incognito chat"));

    expect(tiles()).toHaveLength(1);
    expect(removed(api)).toBe(false);
  });

  it("asks for fewer files when more than ten came back (S31)", async () => {
    const { api, user, emit } = await replying();
    for (const text of ["one", "two"]) {
      for (let count = 0; count < 6; count += 1) await attach(user);
      await user.type(box(), `${text}{Enter}`);
    }
    await emit({ kind: "turn_end", outcome: "stopped" });
    expect(tiles()).toHaveLength(12);

    await user.type(box(), "{Enter}");

    expect(sends(api)).toEqual([]);
    expect(screen.getByRole("alert").textContent).toContain("Too many");
    expect(box().value).toBe("one\ntwo");
  });
});
