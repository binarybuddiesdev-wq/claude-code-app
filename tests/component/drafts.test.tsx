/** Unsent text: one per chat, and back again when a send fails (F2). */
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/renderer/app/App";
import { createAppStore } from "../../src/renderer/stores/app-store";
import { err, type Result } from "../../src/shared/errors";
import { CHAT_ID, FakeApi } from "../fakes/fake-api";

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

async function open(api = new FakeApi()) {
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
  return { api, user, store };
}
const box = () =>
  screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Message" });
const button = (name: string) => screen.getByRole("button", { name });

/** Makes the next send wait for its answer. */
function holdSend(api: FakeApi) {
  const held = Promise.withResolvers<Result<void>>();
  api.chats.send = () => held.promise;
  return (answer: Result<void>) =>
    act(async () => {
      held.resolve(answer);
      await held.promise;
    });
}
const refused = err("INTERNAL", "no");

describe("one draft per chat (F2)", () => {
  it("does not carry text to another chat, and has it on return", async () => {
    const { user } = await open();
    await user.click(button("First"));
    await user.type(box(), "one");

    await user.click(button("Second"));
    expect(box().value).toBe("");

    await user.click(button("First"));
    expect(box().value).toBe("one");
  });

  it("keeps the new-chat screen's text apart from a chat's", async () => {
    const { user } = await open();
    await user.type(box(), "new");

    await user.click(button("First"));
    expect(box().value).toBe("");

    await user.click(button("New"));
    expect(box().value).toBe("new");
  });

  it("keeps the text while another page is shown", async () => {
    const { user } = await open();
    await user.type(box(), "unsent");

    await user.click(button("Projects"));
    await user.click(button("New"));

    expect(box().value).toBe("unsent");
  });

  it("empties the box once the message is sent", async () => {
    const { user, api } = await open();

    await user.type(box(), "sent{Enter}");

    expect(api.calls).toContain("chats.send sent");
    expect(box().value).toBe("");
    await user.click(button("New"));
    expect(box().value).toBe("");
  });

  it("forgets the text of a deleted chat", async () => {
    const { user, store } = await open();
    await user.click(button("First"));
    await user.type(box(), "gone");

    await act(async () => {
      store.deleteChats([FIRST]);
      await Promise.resolve();
    });

    expect(Object.values(store.getState().drafts.texts)).not.toContain("gone");
  });
});

describe("a send that fails (F2)", () => {
  it("puts the text back in a new chat", async () => {
    const api = new FakeApi();
    api.sendResult = refused;
    const { user } = await open(api);

    await user.type(box(), "kept{Enter}");

    expect(box().value).toBe("kept");
  });

  it("puts it back when the chat could not be made", async () => {
    const api = new FakeApi();
    api.createResult = refused;
    const { user } = await open(api);

    await user.type(box(), "kept{Enter}");

    expect(box().value).toBe("kept");
  });

  it("puts it before what was typed meanwhile", async () => {
    const { user, api } = await open();
    await user.click(button("First"));
    const answer = holdSend(api);
    await user.type(box(), "one{Enter}");
    await user.type(box(), "two");

    await answer(refused);

    expect(box().value).toBe("one\ntwo");
  });

  it("puts it back in its own chat, not the one shown now", async () => {
    const { user, api } = await open();
    await user.click(button("First"));
    const answer = holdSend(api);
    await user.type(box(), "first{Enter}");
    await user.click(button("Second"));

    await answer(refused);

    expect(box().value).toBe("");
    await user.click(button("First"));
    expect(box().value).toBe("first");
  });

  it("puts a new chat's message back on the new-chat screen once left", async () => {
    const { user, api } = await open();
    const answer = holdSend(api);
    await user.type(box(), "lost{Enter}");
    await user.click(button("First"));

    await answer(refused);
    await user.click(button("New"));

    expect(box().value).toBe("lost");
  });

  it("leaves a draft alone when sending an old message again fails", async () => {
    const { user, api, store } = await open();
    await user.click(button("First"));
    await user.type(box(), "mine");
    api.sendResult = refused;

    await act(async () => {
      store.retry();
      await Promise.resolve();
    });

    expect(api.calls).toContain("chats.send hello");
    expect(box().value).toBe("mine");
  });
});

describe("incognito text (F31)", () => {
  it("comes along when incognito is switched, and goes when it is left", async () => {
    const { user, store } = await open();
    await user.type(box(), "secret");
    await user.click(button("Incognito chat"));
    expect(box().value).toBe("secret");

    await user.click(button("First"));

    expect(Object.values(store.getState().drafts.texts)).not.toContain(
      "secret",
    );
  });

  it("does not come back when its send fails after it was left", async () => {
    const { user, api, store } = await open();
    await user.click(button("Incognito chat"));
    const answer = holdSend(api);
    await user.type(box(), "secret{Enter}");
    expect(store.getState().chatId).toBe(CHAT_ID);
    await user.click(button("First"));

    await answer(refused);

    expect(Object.values(store.getState().drafts.texts)).not.toContain(
      "secret",
    );
  });
});
