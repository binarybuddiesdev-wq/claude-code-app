import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/renderer/app/App";
import { createAppStore } from "../../src/renderer/stores/app-store";
import type { ChatEvent } from "../../src/shared/chat";
import { FakeApi } from "../fakes/fake-api";
import { err, ok } from "../../src/shared/errors";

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
  return { api, user, emit, store };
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

describe("line numbers of an edit (F38)", () => {
  const edited = (firstLine: number | undefined): ChatEvent[] => [
    { kind: "user_message", text: "go" },
    {
      kind: "tool_call",
      toolUseId: "t2",
      toolName: "Edit",
      input: {
        file_path: "C:\\work\\notes.txt",
        old_string: "three",
        new_string: "three\nfour",
      },
    },
    {
      kind: "tool_result",
      toolUseId: "t2",
      content: "ok",
      isError: false,
      denied: false,
      ...(firstLine === undefined ? {} : { firstLine }),
    },
    { kind: "status", status: "idle" },
  ];

  async function numbers(firstLine: number | undefined) {
    const { user, emit } = await chatting();
    emit(...edited(firstLine));
    const card = screen.getByRole("region", { name: "Changed files" });
    await user.click(within(card).getByRole("button", { name: /notes\.txt/ }));
    return within(card)
      .getAllByRole("row")
      .map((row) => within(row).getAllByRole("cell")[1]?.textContent);
  }

  it("shows where in the file the lines are", async () => {
    expect(await numbers(7)).toEqual(["7", "8"]);
  });

  it("shows none when the place is not known", async () => {
    expect(await numbers(undefined)).toEqual(["", ""]);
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

describe("a text file beside the chat (F47)", () => {
  async function opened() {
    const chat = await chatting();
    chat.emit(...edit, { kind: "status", status: "idle" });
    await chat.user.click(screen.getByRole("button", { name: /notes\.txt/ }));
    return chat;
  }
  const panel = () =>
    screen.getByRole("complementary", { name: "File preview" });

  it("shows it with line numbers, and closes", async () => {
    const { api, user } = await opened();

    await user.click(screen.getByRole("button", { name: "Open" }));

    expect(api.calls).toContain("steps.read t1");
    expect(panel().textContent).toContain("1\n2");
    expect(panel().textContent).toContain("one\ntwo");
    await user.click(screen.getByRole("button", { name: "Close preview" }));
    expect(screen.queryByRole("complementary")).toBeNull();
  });

  it("says why a file cannot be shown", async () => {
    const { api, user } = await opened();
    api.stepRead = err("IO_ERROR", "no");

    await user.click(screen.getByRole("button", { name: "Open" }));

    expect((await screen.findByRole("alert")).textContent).toContain(
      "cannot be shown here",
    );
  });

  it("leaves full width for a card that waits for an answer", async () => {
    const { user, emit } = await opened();
    await user.click(screen.getByRole("button", { name: "Open" }));
    await user.click(screen.getByRole("button", { name: "Full width" }));

    emit({
      kind: "approval_request",
      requestId: "r1",
      toolUseId: "t2",
      toolName: "Bash",
      input: { command: "dir" },
      canAlwaysAllow: false,
    });

    expect(screen.getByRole("main").hasAttribute("inert")).toBe(false);
  });

  it("forgets the tabs of an incognito chat that is left (F31)", async () => {
    const api = new FakeApi();
    const store = createAppStore(api, (flush) => {
      flush();
    });
    render(<App store={store} />);
    await act(() => store.start());
    act(() => {
      store.toggleIncognito();
    });
    await userEvent.type(screen.getByRole("textbox"), "go{Enter}");
    act(() => {
      for (const event of edit) api.emit(event);
      store.showStepFile("t1", "C:\\work\\notes.txt");
    });
    expect(store.getState().panel).not.toBeNull();

    await act(() => store.newChat());

    expect(store.getState().panel).toBeNull();
  });

  it("takes the whole width of the chat and gives it back", async () => {
    const { user } = await opened();
    await user.click(screen.getByRole("button", { name: "Open" }));
    const wide = screen.getByRole("button", { name: "Full width" });

    await user.click(wide);
    expect(wide.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("main").hasAttribute("inert")).toBe(true);

    await user.click(wide);
    expect(screen.getByRole("main").hasAttribute("inert")).toBe(false);
  });
});

describe("environment and outputs (F48)", () => {
  const button = () =>
    screen.getByRole("button", { name: "Environment and outputs" });

  it("shows the chat's memory, connectors and made files, and closes", async () => {
    const { api, user, emit, store } = await chatting();
    emit(
      { kind: "user_message", text: "go" },
      {
        kind: "made_files",
        files: [
          {
            attachmentId: "f1",
            name: "plan.docx",
            size: 1,
            kind: "file" as const,
          },
          {
            attachmentId: "f2",
            name: "plan.docx",
            size: 2,
            kind: "file" as const,
          },
        ],
      },
      { kind: "status", status: "idle" },
    );

    await user.click(button());

    const panel = screen.getByRole("complementary", { name: "File preview" });
    expect(panel.textContent).toContain("MemoryOn");
    expect(panel.textContent).toContain("Connectors needing attention");
    expect(
      within(panel).getAllByRole("button", { name: "plan.docx" }),
    ).toHaveLength(1);
    expect(api.calls.some((call) => call === "connectors.list")).toBe(true);
    await user.click(button());
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(store.getState().panel).toBeNull();
  });

  it("names only the connectors that are waiting", async () => {
    const { api, user, emit } = await chatting();
    emit({ kind: "user_message", text: "go" });
    api.ofChat = [
      { name: "drive", status: "needs-auth", canRemove: true },
      { name: "mail", status: "connected", canRemove: true },
    ];

    await user.click(button());

    const panel = screen.getByRole("complementary", { name: "File preview" });
    expect(panel.textContent).toContain("driveSign in");
    expect(panel.textContent).not.toContain("mail");
  });
});

describe("what the outputs panel must not claim (F48)", () => {
  const button = () =>
    screen.getByRole("button", { name: "Environment and outputs" });
  const panel = () =>
    screen.getByRole("complementary", { name: "File preview" });

  it("says the connectors are not known rather than none", async () => {
    const { api, user, emit } = await chatting();
    api.ofChat = [];
    emit({ kind: "user_message", text: "go" });

    await user.click(button());

    expect(panel().textContent).toContain("attentionNot known yet");
  });

  it("never shows another chat's connectors", async () => {
    const { api, user, emit, store } = await chatting();
    api.ofChat = [];
    emit({ kind: "user_message", text: "go" });
    await user.click(button());
    api.ofChat = [{ name: "other", status: "failed", canRemove: true }];

    await act(() => store.plugins.loadOfChat(Promise.resolve("another-chat")));

    expect(panel().textContent).not.toContain("other");
  });
});

describe("undo (F49)", () => {
  const turnOf = (checkpoint: string): ChatEvent[] => [
    { kind: "user_message", text: "go", checkpoint },
    ...edit.slice(1),
    { kind: "status", status: "idle" },
  ];
  const undo = () => screen.getByRole("button", { name: "Undo" });

  it("asks first, then undoes, and the card says so", async () => {
    const { api, user, emit } = await chatting();
    emit(...turnOf("k1"));

    await user.click(undo());

    expect(screen.getByRole("alertdialog").textContent).toContain("a.ts");
    expect(api.calls).not.toContain("undo.run k1");
    await user.click(screen.getByRole("button", { name: "Undo changes" }));
    expect(api.calls).toContain("undo.run k1");
    emit({ kind: "files_undone", checkpoint: "k1" });
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    expect(screen.getByText("Undone")).toBeTruthy();
  });

  it("changes nothing on Cancel", async () => {
    const { api, user, emit } = await chatting();
    emit(...turnOf("k1"));

    await user.click(undo());
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(api.calls).not.toContain("undo.run k1");
  });

  it("names the files that stop it, and offers no way round", async () => {
    const { api, user, emit } = await chatting();
    api.undoPreview = ok({ files: [], blocked: ["a.ts"] });
    emit(...turnOf("k1"));

    await user.click(undo());

    expect((await screen.findByRole("alert")).textContent).toContain("a.ts");
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("is offered only on the newest card, and not while answering", async () => {
    const { emit } = await chatting();
    emit(...turnOf("k1"), ...turnOf("k2"));
    expect(screen.getAllByRole("button", { name: "Undo" })).toHaveLength(1);

    emit({ kind: "status", status: "responding" });

    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("is not offered for a turn with no checkpoint", async () => {
    const { emit } = await chatting();

    emit(...edit, { kind: "status", status: "idle" });

    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });
});

describe("a card that waits while the panel is open (F4, F47)", () => {
  const card: ChatEvent = {
    kind: "approval_request",
    requestId: "r1",
    toolUseId: "t9",
    toolName: "Bash",
    input: { command: "dir" },
    canAlwaysAllow: false,
  };
  const panel = () =>
    screen.getByRole("complementary", { name: "File preview" });
  const isSetAside = () => panel().hasAttribute("data-set-aside");

  async function open() {
    const chat = await chatting();
    chat.emit({ kind: "user_message", text: "go" });
    await chat.user.click(
      screen.getByRole("button", { name: "Environment and outputs" }),
    );
    return chat;
  }

  it("sets the panel aside until the card is answered", async () => {
    const { emit } = await open();
    expect(isSetAside()).toBe(false);

    emit(card);
    expect(isSetAside()).toBe(true);

    emit({ kind: "approval_answer", requestId: "r1", decision: "allow" });
    expect(isSetAside()).toBe(false);
  });

  it("leaves a panel the user brought back when another card comes", async () => {
    const { emit, store } = await open();
    emit(card);
    act(() => {
      store.showStepFile("t1", "C:\\work\\notes.txt");
      store.toggleWide();
    });

    // Hiding it now would put the first card, already live, under the pointer (S26).
    emit({ ...card, requestId: "r2", toolUseId: "t10" });

    expect(isSetAside()).toBe(false);
    expect(store.getState().panel?.isWide).toBe(true);
  });

  it("shows a hidden panel from the header button, not closes it", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const { emit, user } = await open();
    emit(card);

    await user.click(
      screen.getByRole("button", { name: "Environment and outputs" }),
    );

    expect(isSetAside()).toBe(false);
    vi.unstubAllGlobals();
  });

  it("brings it back when the user opens something", async () => {
    const { emit, store } = await open();
    emit(card);

    act(() => {
      store.showStepFile("t1", "C:\\work\\notes.txt");
    });

    expect(isSetAside()).toBe(false);
  });
});
