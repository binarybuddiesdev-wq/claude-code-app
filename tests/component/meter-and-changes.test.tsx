import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { App } from "../../src/renderer/app/App";
import { createAppStore } from "../../src/renderer/stores/app-store";
import type { ChatEvent } from "../../src/shared/chat";
import { FakeApi } from "../fakes/fake-api";
import { err } from "../../src/shared/errors";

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

async function chatting() {
  const api = new FakeApi();
  const user = userEvent.setup();
  const store = createAppStore(api, (flush) => {
    flush();
  });
  render(<App store={store} />);
  await act(() => store.start());
  await user.type(screen.getByRole("textbox"), "go{Enter}");
  const emit = (...events: ChatEvent[]) => {
    act(() => {
      for (const event of events) api.emit(event);
    });
  };
  return { api, user, emit };
}

const edit: ChatEvent[] = [
  { kind: "user_message", text: "go" },
  {
    kind: "tool_call",
    toolUseId: "t1",
    toolName: "Write",
    input: { file_path: "C:\\work\\notes.txt", content: "one\ntwo" },
  },
  {
    kind: "tool_result",
    toolUseId: "t1",
    content: "ok",
    isError: false,
    denied: false,
  },
];

describe("changed files (F38)", () => {
  it("lists them once the answer is over, and opens the differences", async () => {
    const { user, emit } = await chatting();

    emit(...edit, { kind: "status", status: "responding" });
    expect(screen.queryByRole("region", { name: "Changed files" })).toBeNull();

    emit({ kind: "status", status: "idle" });
    const card = screen.getByRole("region", { name: "Changed files" });
    expect(card.textContent).toContain("notes.txt");
    expect(card.textContent).toContain("+2");

    await user.click(screen.getByRole("button", { name: /notes\.txt/ }));
    expect(card.textContent).toContain("two");
  });
});

describe("usage meter (F39)", () => {
  it("shows what Claude Code last reported under the box", async () => {
    const { emit } = await chatting();
    expect(screen.queryByRole("group", { name: "Usage" })).toBeNull();

    emit({ kind: "user_message", text: "go" });
    emit({
      kind: "meter",
      context: 3,
      fiveHour: { percent: 11, resetsAt: 4_000_000_000 },
      week: { percent: 22, resetsAt: 4_000_000_000 },
    });

    expect(screen.getByRole("group", { name: "Usage" }).textContent).toBe(
      "Context 3%5-hour 11%Week 22%",
    );
  });
});

describe("open in editor (F46)", () => {
  it("asks for the step's file, by the step's id only", async () => {
    const { api, user, emit } = await chatting();
    emit(...edit, { kind: "status", status: "idle" });

    await user.click(screen.getByRole("button", { name: /notes\.txt/ }));
    await user.click(screen.getByRole("button", { name: "Open in editor" }));

    expect(api.calls).toContain("steps.openInEditor t1");
  });

  it("says when the file is no longer there", async () => {
    const { api, user, emit } = await chatting();
    api.editorResult = err("FILE_GONE", "gone");
    emit(...edit, { kind: "status", status: "idle" });

    await user.click(screen.getByRole("button", { name: /notes\.txt/ }));
    await user.click(screen.getByRole("button", { name: "Open in editor" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "The file is not there any more.",
    );
  });
});
