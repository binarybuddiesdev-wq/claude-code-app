import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { App } from "../../src/renderer/app/App";
import { createAppStore } from "../../src/renderer/stores/app-store";
import type { ChatEvent } from "../../src/shared/chat";
import { err, ok } from "../../src/shared/errors";
import { CHAT_ID, FakeApi, FOLDER } from "../fakes/fake-api";
import JSZip from "jszip";
import { docxFile, pptxFile } from "../support/documents";

// jsdom computes no layout, so nothing ever changes size; e2e checks the following.
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// Most tests read the reply at once; the typing tests turn motion back on.
let isMotionReduced = true;
window.matchMedia = (query) =>
  Object.assign(new EventTarget(), {
    matches: isMotionReduced,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
  });

// The pages loaded on first use, so that no test's time goes on reading their files.
beforeAll(async () => {
  await import("../../src/renderer/features/plugins/PluginsPage");
  await import("../../src/renderer/features/scheduled/ScheduledPage");
  await import("../../src/renderer/features/settings/SettingsDialog");
}, 30_000);

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  isMotionReduced = true;
});

async function open(api = new FakeApi()) {
  const user = userEvent.setup();
  const store = createAppStore(api, (flush) => {
    flush();
  });
  render(<App store={store} />);
  await act(() => store.start());
  const emit = (...events: ChatEvent[]) => {
    act(() => {
      for (const event of events) api.emit(event);
    });
  };
  return { api, user, store, emit };
}

const box = () =>
  screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Message" });
const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>("button", { name });

/** Opens the folder menu and takes one of its entries. */
async function chooseFolder(
  user: ReturnType<typeof userEvent.setup>,
  entry = "Add folder…",
) {
  await user.click(button("Choose folder"));
  await user.click(screen.getByRole("menuitemradio", { name: entry }));
}

/** A trusted folder chosen and one message sent. */
async function chatting(api = new FakeApi()) {
  const context = await open(api);
  await chooseFolder(context.user);
  await context.user.click(button("Trust this folder"));
  await context.user.type(box(), "hello{Enter}");
  context.emit(
    { kind: "user_message", text: "hello" },
    { kind: "status", status: "starting" },
  );
  return context;
}

const reply = (text: string): ChatEvent => ({
  kind: "assistant_text",
  messageId: "m1",
  text,
});

describe("keys between chats (F44)", () => {
  const chat = (chatId: string, title: string, updatedAt: string) => ({
    chatId,
    title,
    updatedAt,
    isPinned: false,
    isArchived: false,
    isUnread: false,
    sectionId: null,
    isScheduled: false,
    createdAt: updatedAt,
    projectId: null,
  });

  it("goes to the next and previous chat, and closes it", async () => {
    const api = new FakeApi();
    api.saved = [
      chat("33333333-3333-4333-8333-333333333333", "Newer", "2026-02-02"),
      chat("44444444-4444-4444-8444-444444444444", "Older", "2026-01-01"),
    ];
    const { user } = await open(api);
    const isOpen = async (title: string) => {
      await waitFor(() => {
        expect(screen.getByRole("banner").textContent).toContain(title);
      });
    };
    const press = (code: string) =>
      user.keyboard(`{Control>}{Shift>}[${code}]{/Shift}{/Control}`);

    await press("BracketRight");
    await isOpen("Newer");
    await press("BracketRight");
    await isOpen("Older");
    await press("BracketLeft");
    await isOpen("Newer");

    await user.keyboard("{Control>}[KeyW]{/Control}");
    await waitFor(() => {
      expect(screen.getByRole("banner").textContent).not.toContain("Newer");
    });
  });

  it("counts from the chat just asked for, however fast the keys are", async () => {
    const api = new FakeApi();
    api.saved = [
      chat("33333333-3333-4333-8333-333333333333", "Newer", "2026-02-02"),
      chat("44444444-4444-4444-8444-444444444444", "Older", "2026-01-01"),
    ];
    await open(api);
    const next = () => {
      fireEvent.keyDown(window, {
        code: "BracketRight",
        ctrlKey: true,
        shiftKey: true,
      });
    };

    act(() => {
      next();
      next();
    });

    await waitFor(() => {
      expect(screen.getByRole("banner").textContent).toContain("Older");
    });
  });

  it("keeps what is behind the list out of reach", async () => {
    const { user } = await chatting();

    await user.keyboard("{Control>}/{/Control}");

    expect(screen.getByRole("log").closest("[inert]")).not.toBeNull();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("log").closest("[inert]")).toBeNull();
  });

  it("lists the shortcuts, and Escape closes the list only", async () => {
    const { user, api } = await chatting();

    await user.keyboard("{Control>}/{/Control}");
    const list = screen.getByRole("dialog", { name: "Keyboard shortcuts" });
    expect(within(list).getByText("Ctrl+W")).toBeTruthy();
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(JSON.stringify(api.calls)).not.toContain("chats.stop");
  });
});

describe("files after @ (F45)", () => {
  const withFiles = async () => {
    const context = await chatting();
    context.api.files = ["src/app.ts", "my notes.txt"];
    context.emit({ kind: "turn_end", outcome: "done" });
    return context;
  };

  it("suggests the folder's files and puts the chosen path in the box", async () => {
    const { user } = await withFiles();

    await user.type(box(), "read @app");
    await user.click(await screen.findByRole("option", { name: "src/app.ts" }));

    expect(box().value).toBe("read @src/app.ts ");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("takes one by Enter without sending, and quotes a path with a space", async () => {
    const { user, api } = await withFiles();
    const sends = () =>
      api.calls.filter((call) => call.startsWith("chats.send")).length;
    const before = sends();

    await user.type(box(), "@my");
    await screen.findByRole("option", { name: "my notes.txt" });
    await user.keyboard("{Enter}");

    expect(box().value).toBe('@"my notes.txt" ');
    expect(sends()).toBe(before);
  });

  it("forgets the list when another folder is chosen", async () => {
    const api = new FakeApi();
    api.files = ["src/app.ts"];
    const { user } = await open(api);
    await user.type(box(), "@app");
    await screen.findByRole("option", { name: "src/app.ts" });

    await chooseFolder(user);
    await user.click(button("Trust this folder"));

    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("closes on Escape, and is not shown for an address", async () => {
    const { user } = await withFiles();

    await user.type(box(), "a@app");
    expect(screen.queryByRole("listbox")).toBeNull();
    await user.type(box(), " @app");
    await screen.findByRole("listbox");
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("listbox")).toBeNull();
    expect(box().value).toBe("a@app @app");
  });
});

describe("exporting a chat (F43)", () => {
  it("is asked for from the chat's menu, by its id", async () => {
    const ID = "33333333-3333-4333-8333-333333333333";
    const api = new FakeApi();
    api.saved = [
      {
        chatId: ID,
        title: "One",
        updatedAt: new Date().toISOString(),
        isPinned: false,
        isArchived: false,
        isUnread: false,
        sectionId: null,
        isScheduled: false,
        createdAt: "2026-01-01T00:00:00.000Z",
        projectId: null,
      },
    ];
    const { user } = await open(api);
    await user.click(button("One"));
    await user.click(button("Chat menu"));
    await user.click(
      screen.getByRole("menuitem", { name: "Export as Markdown" }),
    );

    expect(api.calls).toContain(`chats.export:${ID}`);
  });
});

describe("find in chat (F42)", () => {
  const found = async (text: string) => {
    const bar = screen.getByRole("search");
    await waitFor(() => {
      expect(within(bar).getByRole("status").textContent).toBe(text);
    });
  };

  it("counts, goes on and back, and closes with Escape", async () => {
    const { user, emit, api } = await chatting();
    emit(reply("tea and Tea"));

    await user.keyboard("{Control>}f{/Control}");
    await user.type(
      screen.getByRole("searchbox", { name: "Find in chat" }),
      "tea",
    );
    await found("1 of 2");
    await user.keyboard("{Enter}");
    await found("2 of 2");
    await user.keyboard("{Enter}");
    await found("1 of 2");
    await user.click(button("Previous"));
    await found("2 of 2");

    // Text that arrives later is counted as well.
    emit({ kind: "assistant_text", messageId: "m2", text: "more tea" });
    await found("2 of 3");

    // From a button too, without also stopping the reply.
    await user.click(button("Next"));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("search")).toBeNull();
    expect(JSON.stringify(api.calls)).not.toContain("chats.stop");
  });
});

describe("start-up health (F12)", () => {
  it("explains a missing install and retries", async () => {
    const api = new FakeApi();
    api.healthResult = err("CLAUDE_NOT_FOUND", "gone");
    const { user } = await open(api);
    expect(
      screen.getByRole("heading", { name: "Claude Code is not installed" }),
    ).toBeDefined();
    expect(
      screen.getByText("https://code.claude.com/docs/en/setup"),
    ).toBeDefined();
    expect(screen.queryByRole("link")).toBeNull();

    api.healthResult = ok({
      path: "C:\\claude.exe",
      version: "2.1.355",
      isOutdated: false,
    });
    await user.click(button("Retry"));

    expect(box()).toBeDefined();
  });

  it("shows no chat screen before the settings are read", async () => {
    const api = new FakeApi();
    const read = api.preferences.get;
    let answer: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      answer = resolve;
    });
    Object.assign(api.preferences, { get: () => held.then(read) });
    const store = createAppStore(api, (flush) => {
      flush();
    });
    render(<App store={store} />);
    let started: Promise<void> = Promise.resolve();
    await act(async () => {
      started = store.start();
      await Promise.resolve();
    });

    // Or a setting chosen in that moment is overwritten by the saved one.
    expect(screen.queryByRole("textbox", { name: "Message" })).toBeNull();

    await act(async () => {
      answer();
      await started;
    });
    expect(box()).toBeDefined();
  });

  it("warns about an old version and lets the warning be dismissed", async () => {
    const api = new FakeApi();
    api.healthResult = ok({
      path: "C:\\claude.exe",
      version: "2.0.0",
      isOutdated: true,
    });
    const { user } = await open(api);
    expect(screen.getByRole("status").textContent).toContain("2.0.0");

    await user.click(button("Dismiss"));

    expect(screen.queryByText(/2\.0\.0/)).toBeNull();
    expect(box()).toBeDefined();
  });
});

describe("folders and trust (F1, S29, S30)", () => {
  it("sends straight away, with no folder chosen", async () => {
    const { user, api } = await open();

    await user.type(box(), "hello{Enter}");

    expect(api.calls).toContain("chats.create null");
    expect(api.calls).toContain("chats.send hello");
  });

  it("can go back to no folder", async () => {
    const api = new FakeApi();
    api.recent = [{ ...FOLDER, trusted: true }];
    const { user } = await open(api);
    await chooseFolder(user, "my-project");

    await user.click(button("my-project"));
    await user.click(screen.getByRole("menuitemradio", { name: "No folder" }));
    await user.type(box(), "hello{Enter}");

    expect(api.calls).toContain("chats.create null");
  });

  it("asks before using a new folder, naming its path and the risk", async () => {
    const { user } = await open();

    await chooseFolder(user);

    const dialog = screen.getByRole("alertdialog", {
      name: "Do you trust this folder?",
    });
    expect(dialog.textContent).toContain(FOLDER.path);
    expect(dialog.textContent).toMatch(
      /settings, hooks and MCP servers.*run code/,
    );
    expect(document.activeElement).toBe(button("Cancel"));
  });

  it("leaves the folder unused when trust is declined", async () => {
    const { user, api } = await open();
    await chooseFolder(user);

    await user.click(button("Cancel"));
    await user.type(box(), "hello{Enter}");

    expect(api.calls.some((call) => call.startsWith("folders.trust"))).toBe(
      false,
    );
    expect(api.calls).toContain("chats.create null");
  });

  it("offers recent folders, and does not ask again for a trusted one", async () => {
    const api = new FakeApi();
    api.recent = [{ ...FOLDER, trusted: true }];
    const { user } = await open(api);

    await chooseFolder(user, "my-project");

    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(button("my-project")).toBeDefined();
  });

  it("does nothing when the dialog is cancelled", async () => {
    const api = new FakeApi();
    api.picked = null;
    const { user } = await open(api);

    await chooseFolder(user);

    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});

describe("chat (F2, F6)", () => {
  it("sends on Enter and keeps Shift+Enter as a new line", async () => {
    const { user, api } = await open();
    await chooseFolder(user);
    await user.click(button("Trust this folder"));

    await user.type(box(), "one{Shift>}{Enter}{/Shift}two{Enter}");

    expect(api.calls).toContain(`chats.create ${FOLDER.folderId}`);
    expect(api.calls).toContain("chats.send one\ntwo");
    expect(box().value).toBe("");
  });

  it("shows the message, the status and the streamed reply", async () => {
    const { emit } = await chatting();
    expect(screen.getByText("Starting…")).toBeDefined();

    emit({ kind: "assistant_text_delta", messageId: "m1", text: "Hi th" });
    expect(screen.getByRole("log").textContent).toContain("Hi th");

    emit(
      reply("Hi there"),
      { kind: "turn_end", outcome: "done" },
      { kind: "status", status: "idle" },
    );
    expect(screen.getByRole("log").textContent).toContain("Hi there");
    expect(screen.queryByText("Starting…")).toBeNull();
  });

  it("ignores events of another chat", async () => {
    const { api } = await chatting();

    act(() => {
      api.emit(reply("someone else"), `not-${CHAT_ID}`);
    });

    expect(screen.queryByText("someone else")).toBeNull();
  });

  it("turns Send into Stop, which Escape also does", async () => {
    const { user, api, emit } = await chatting();
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();

    await user.click(button("Stop"));
    await user.keyboard("{Escape}");
    emit(
      { kind: "turn_end", outcome: "stopped" },
      { kind: "status", status: "idle" },
    );

    expect(api.calls.filter((call) => call === "chats.stop")).toHaveLength(2);
    expect(screen.getByText("Stopped")).toBeDefined();
    expect(button("Send")).toBeDefined();
  });

  it("offers Retry when not logged in (F12)", async () => {
    const { user, api, emit } = await chatting();
    emit(
      { kind: "notice", text: "Not logged in", code: "CLAUDE_NOT_LOGGED_IN" },
      { kind: "turn_end", outcome: "error", error: "Not logged in" },
      { kind: "status", status: "idle" },
    );
    expect(
      screen.getByText(
        'Open a terminal, run "claude", log in, then click Retry.',
      ),
    ).toBeDefined();

    await user.click(button("Retry"));

    expect(api.calls).toContain("chats.send hello");
  });

  it("shows a refused send inline and becomes usable again", async () => {
    const api = new FakeApi();
    api.createResult = err("FOLDER_NOT_TRUSTED", "no");
    const { user } = await open(api);
    await chooseFolder(user);
    await user.click(button("Trust this folder"));

    await user.type(box(), "hello{Enter}");

    expect(screen.getByRole("log").textContent).toContain(
      "This folder is not trusted.",
    );
    expect(button("Send")).toBeDefined();
  });

  it("starts a new chat and lets the reply in the old one carry on", async () => {
    const { user, api } = await chatting();

    await user.click(button("New"));

    expect(api.calls).not.toContain("chats.stop");
    expect(screen.queryByRole("log")).toBeNull();
    await user.keyboard("{Control>}n{/Control}");
    expect(box()).toBeDefined();
  });
});

describe("rendering replies safely", () => {
  async function shown(text: string) {
    const context = await chatting();
    context.emit(
      reply(text),
      { kind: "turn_end", outcome: "done" },
      { kind: "status", status: "idle" },
    );
    return { ...context, log: screen.getByRole("log") };
  }

  it("renders a table, a list and a code block", async () => {
    const { log } = await shown(
      "| a |\n|-|\n| 1 |\n\n- item\n\n```js\nconst a = 1;\n```",
    );

    expect(screen.getByRole("table")).toBeDefined();
    expect(screen.getByRole("listitem")).toBeDefined();
    expect(log.querySelector("pre")?.textContent).toContain("const a = 1;");
    await waitFor(() => {
      expect(log.querySelector(".hljs-keyword")?.textContent).toBe("const");
    });
  });

  it("shows raw HTML as text and runs nothing (S10)", async () => {
    const { log } = await shown(
      "<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>",
    );

    expect(log.querySelector("script, img")).toBeNull();
    expect(log.textContent).toContain("<script>alert(1)</script>");
    expect(log.textContent).toContain("<img src=x onerror=alert(1)>");
  });

  it("escapes HTML inside a highlighted code block", async () => {
    const { log } = await shown('```xml\n<img src=x onerror="alert(1)">\n```');

    await waitFor(() => {
      expect(log.querySelector(".hljs-tag")).not.toBeNull();
    });
    expect(log.querySelector("img")).toBeNull();
  });

  it("shows a remote image as a link and loads nothing (S11)", async () => {
    const { log } = await shown("![x](https://example.com/p.png)");

    expect(log.querySelector("img")).toBeNull();
    expect(screen.getByRole("link").textContent).toBe(
      "https://example.com/p.png",
    );
  });

  it("opens web links outside the window and shows the address on hover (S12)", async () => {
    const { user, api } = await shown("[site](https://example.com/)");
    const link = screen.getByRole("link", { name: "site" });
    expect(link.getAttribute("title")).toBe("https://example.com/");

    await user.click(link);

    expect(api.calls.at(-1)).toBe("shell.openExternal https://example.com/");
  });

  it.each([
    "javascript:alert(1)",
    "file:///C:/x",
    "data:text/html,x",
    "relative/path",
  ])("does not make a link of %s (S12)", async (url) => {
    await shown(`[bad](${url})`);

    expect(screen.queryByRole("link")).toBeNull();
  });

  it("copies a message and a code block through main", async () => {
    const { user, api } = await shown("text\n\n```\ncode\n```");

    await user.click(button("Copy code"));
    expect(api.calls.at(-1)).toBe("shell.copyText code\n");
    await user.click(button("Copy message"));
    expect(api.calls.at(-1)).toContain("shell.copyText text");
    expect(button("Copy message").textContent).toBe("Copied");
  });

  it("says when a copy failed", async () => {
    const { user, api } = await shown("text");
    api.copyResult = err("IO_ERROR", "no");

    await user.click(button("Copy message"));

    expect(button("Copy message").textContent).toBe("Copy failed");
  });
});

describe("layout (05-UI §4, §7)", () => {
  it("toggles the sidebar from its buttons and with Ctrl+B", async () => {
    const { user } = await open();

    await user.click(button("Close sidebar"));
    expect(screen.queryByRole("navigation")).toBeNull();
    await user.click(button("Open sidebar"));
    expect(screen.getByRole("navigation")).toBeDefined();
    await user.keyboard("{Control>}b{/Control}");

    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("closes the sidebar when the window becomes narrow", async () => {
    await open();
    const width = window.innerWidth;

    act(() => {
      window.innerWidth = 800;
      window.dispatchEvent(new Event("resize"));
    });
    expect(screen.queryByRole("navigation")).toBeNull();

    act(() => {
      window.innerWidth = width;
      window.dispatchEvent(new Event("resize"));
    });
    expect(screen.getByRole("navigation")).toBeDefined();
  });

  it("names the open chat in the sidebar and header", async () => {
    await chatting();

    expect(screen.getByRole("navigation").textContent).toContain("hello");
    expect(screen.getByRole("banner").textContent).toContain("hello");
    expect(screen.getByRole("banner").textContent).toContain("my-project");
  });

  it("works the folder menu from the keyboard", async () => {
    const api = new FakeApi();
    api.recent = [{ ...FOLDER, trusted: true }];
    const { user } = await open(api);

    await user.click(button("Choose folder"));
    // The recent folder, "No folder", "Add folder…".
    const [first, second, third] = screen.getAllByRole("menuitemradio");
    expect(document.activeElement).toBe(first);
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(second);
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(third);
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(first);
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(button("Choose folder"));
  });

  it("closes the folder menu when focus leaves it", async () => {
    const { user } = await open();
    await user.click(button("Choose folder"));

    await user.click(box());

    expect(screen.queryByRole("menu")).toBeNull();
  });
});

it("names a chat without a folder in the header", async () => {
  const { user, emit } = await open();
  await user.type(box(), "hello{Enter}");

  emit({ kind: "user_message", text: "hello" });

  // The title and its menu; no folder name.
  expect(screen.getByRole("banner").textContent).toBe("hello⋯");
});

describe("starting Claude Code ahead (02 §3)", () => {
  const creates = (api: FakeApi) =>
    api.calls.filter((call) => call.startsWith("chats.create"));

  it("creates the chat when the screen opens, and the message uses it", async () => {
    const { user, api } = await open();
    expect(creates(api)).toEqual(["chats.create null"]);

    await user.type(box(), "hello{Enter}");

    expect(creates(api)).toHaveLength(1);
    expect(api.calls).toContain("chats.send hello");
  });

  it("starts again for another folder, but not before it is trusted", async () => {
    const { user, api } = await open();
    await chooseFolder(user);
    expect(creates(api)).toHaveLength(1);

    await user.click(button("Trust this folder"));

    expect(creates(api).at(-1)).toBe(`chats.create ${FOLDER.folderId}`);
  });

  it("starts the next one on New chat", async () => {
    const { user, api } = await chatting();
    const before = creates(api).length;

    await user.click(button("New"));

    expect(creates(api)).toHaveLength(before + 1);
  });

  it("starts the next one when a reply ends, and New holds on to it", async () => {
    const { user, api } = await chatting();
    const before = creates(api).length;
    act(() => {
      api.emit({ kind: "turn_end", outcome: "done" });
    });
    await waitFor(() => {
      expect(creates(api)).toHaveLength(before + 1);
    });

    act(() => {
      api.emit({ kind: "turn_end", outcome: "done" });
    });
    await user.click(button("New"));

    expect(creates(api).slice(before)).toEqual([
      `chats.create ${FOLDER.folderId}`,
      `chats.create ${FOLDER.folderId} held`,
    ]);
  });

  it("leaves a folder that is removed in Settings", async () => {
    const api = new FakeApi();
    api.recent = [{ ...FOLDER, trusted: true }];
    const { user } = await open(api);
    await chooseFolder(user, FOLDER.name);
    await user.click(button("Claude Code App"));
    await user.click(screen.getByRole("menuitem", { name: /^Settings/ }));
    await screen.findByRole("dialog", { name: "Settings" });
    await user.click(button("Code"));
    const before = creates(api).length;

    await user.click(await screen.findByRole("button", { name: /^Remove / }));

    await waitFor(() => {
      expect(creates(api).slice(before)).toEqual(["chats.create null"]);
    });
  });

  it("asks again for the skills and connectors it had kept, once", async () => {
    const { user, api } = await open();
    const asked = () =>
      api.calls.filter((call) => call.startsWith("plugins.reported"));

    await user.type(box(), "/");
    await waitFor(() => {
      expect(asked()).toEqual([
        "plugins.reported false",
        "plugins.reported true",
      ]);
    });
    await user.type(box(), "re");

    expect(asked().filter((call) => call.endsWith("true"))).toHaveLength(1);
  });

  it("tries again when starting ahead failed", async () => {
    const api = new FakeApi();
    api.createResult = err("CLAUDE_NOT_FOUND", "gone");
    const { user } = await open(api);
    await user.type(box(), "hello{Enter}");
    api.createResult = ok({ chatId: CHAT_ID });

    await user.click(button("New"));
    // The message that failed is still in the box (F2).
    await user.type(box(), "{Enter}");

    expect(api.calls).toContain("chats.send hello");
  });
});

describe("approvals (F4, S23, S25, S26)", () => {
  const ask = (toolName: string, input: Record<string, unknown>) => ({
    kind: "approval_request" as const,
    requestId: "r1",
    toolUseId: "t1",
    toolName,
    input,
    canAlwaysAllow: false,
  });
  const card = () => screen.getByRole("group", { name: /^Allow Claude/ });
  const afterDelay = () =>
    act(() => new Promise((resolve) => setTimeout(resolve, 550)));
  const answers = (api: FakeApi) =>
    api.calls.filter((call) => call.startsWith("approvals.answer"));

  async function asked(event: ChatEvent) {
    const context = await chatting();
    context.emit(event, { kind: "status", status: "waiting_approval" });
    return context;
  }

  it("shows the complete command and every other field", async () => {
    await asked(ask("Bash", { command: "rm -r build\necho done", timeout: 5 }));

    expect(card().textContent).toContain("rm -r build\necho done");
    expect(card().textContent).toContain('"timeout": 5');
  });

  it("shows the path and both sides of an edit", async () => {
    await asked(
      ask("Edit", {
        file_path: "C:\\dev\\a.ts",
        old_string: "before",
        new_string: "after",
      }),
    );

    // The file is read first, so that the change can be shown in it.
    await waitFor(() => {
      expect(card().textContent).toContain("before");
    });
    for (const text of ["C:\\dev\\a.ts", "before", "after"]) {
      expect(card().textContent).toContain(text);
    }
  });

  it("shows what a write changes in the current file, line by line", async () => {
    const api = new FakeApi();
    api.currentContent = "keep\nold line";
    const context = await chatting(api);
    context.emit(
      ask("Write", { file_path: "a.txt", content: "keep\nnew line" }),
      { kind: "status", status: "waiting_approval" },
    );

    await waitFor(() => {
      expect(card().textContent).toContain("old line");
    });
    const rows = [...card().querySelectorAll("tr")].map((row) =>
      [...row.querySelectorAll("td")].map((cell) => cell.textContent).join("|"),
    );
    expect(rows).toEqual(["|1|keep", "removed|2|old line", "added|2|new line"]);
  });

  it("shows an edit with the lines around it, from the file", async () => {
    const api = new FakeApi();
    api.currentContent = "one\ntwo\nthree\nfour\nfive\nsix\nsay hello\neight";
    const context = await chatting(api);
    context.emit(
      ask("Edit", {
        file_path: "a.txt",
        old_string: "hello",
        new_string: "hi",
      }),
      { kind: "status", status: "waiting_approval" },
    );

    await waitFor(() => {
      expect(card().textContent).toContain("say hi");
    });
    const rows = [...card().querySelectorAll("tr")].map((row) =>
      [...row.querySelectorAll("td")].map((cell) => cell.textContent).join("|"),
    );
    expect(rows).toEqual([
      "|⋯",
      "|4|four",
      "|5|five",
      "|6|six",
      "removed|7|say hello",
      "added|7|say hi",
      "|8|eight",
    ]);
  });

  it("does not build a huge file to show a replace-all", async () => {
    const api = new FakeApi();
    api.currentContent = "a".repeat(10_000);
    const context = await chatting(api);
    context.emit(
      ask("Edit", {
        file_path: "a.txt",
        old_string: "a",
        new_string: "b".repeat(1000),
        replace_all: true,
      }),
    );

    // Only the two texts of the edit are shown.
    await waitFor(() => {
      expect(card().querySelectorAll("tr")).toHaveLength(2);
    });
  });

  it("says that an edit changes only line endings", async () => {
    const api = new FakeApi();
    api.currentContent = "one\ntwo\n";
    const context = await chatting(api);
    context.emit(
      ask("Edit", {
        file_path: "a.txt",
        old_string: "one\n",
        new_string: "one\r\n",
      }),
    );

    await waitFor(() => {
      expect(card().textContent).toContain("Only line endings change.");
    });
  });

  it("keeps a typed note when the status changes around the card", async () => {
    const { emit, user } = await asked(ask("Bash", { command: "ls" }));
    await waitFor(() => {
      expect(button("Add note").hasAttribute("disabled")).toBe(false);
    });
    await user.click(button("Add note"));
    await user.type(
      screen.getByRole("textbox", { name: /instead/ }),
      "use dir",
    );

    emit({ kind: "status", status: "thinking" });

    expect(
      screen.getByRole<HTMLInputElement>("textbox", { name: /instead/ }).value,
    ).toBe("use dir");
  });

  it("previews a file of a sent message from the chat's copy", async () => {
    const api = new FakeApi();
    const context = await chatting(api);
    context.emit({
      kind: "user_message",
      text: "read it",
      attachments: [
        {
          attachmentId: "a1",
          name: "n.pdf",
          kind: "file",
          size: 2,
          isPreviewable: true,
        },
      ],
    });
    // Nothing is read or drawn until it is asked for.
    expect(api.calls.join()).not.toContain("attachments.preview");

    await context.user.click(button("Open n.pdf"));

    expect(screen.getByRole("dialog", { name: "n.pdf" })).toBeDefined();
    expect(api.calls).toContain("attachments.preview a1 sent");
    await context.user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks for input above the card", async () => {
    await asked(ask("Bash", { command: "ls" }));

    const log = screen.getByRole("log").textContent;
    expect(log.indexOf("Needs your input")).toBeLessThan(
      log.indexOf("Allow Claude"),
    );
  });

  it("makes hidden characters visible (S25)", async () => {
    await asked(ask("Bash", { command: "echo \u202Egpj.exe\u0007" }));

    expect(card().textContent).toContain("echo \\u{202E}gpj.exe\\u{0007}");
  });

  it("cannot be always-allowed from the keyboard (S26)", async () => {
    const { user, api } = await asked({
      ...ask("Bash", { command: "ls" }),
      canAlwaysAllow: true,
    });
    await afterDelay();

    await user.click(button("More ways to allow"));
    // Opening it puts focus on no answer (S26).
    const always = screen.getByRole("button", { name: /^Always allow/ });
    expect(document.activeElement).not.toBe(always);
    always.focus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");

    expect(answers(api)).toEqual([]);
  });

  it("does nothing for 500 ms, and takes focus off the buttons (S26)", async () => {
    const { user, api } = await asked(ask("Bash", { command: "ls" }));
    expect(button("Allow once").disabled).toBe(true);
    expect(document.activeElement).toBe(card());

    await user.click(button("Allow once"));

    expect(answers(api)).toEqual([]);
  });

  it("cannot be allowed from the keyboard (S26)", async () => {
    const { user, api } = await asked(ask("Bash", { command: "ls" }));
    await afterDelay();

    button("Allow once").focus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");

    expect(answers(api)).toEqual([]);
  });

  it.each([
    ["\u{E0041}", "E0041"],
    ["\uFE0F", "FE0F"],
    ["\u3164", "3164"],
    ["\u00A0", "00A0"],
  ])("writes out %j too (S25)", async (character, code) => {
    await asked(ask("Bash", { command: `a${character}b\n\tc` }));

    expect(card().textContent).toContain(`a\\u{${code}}b\n\tc`);
  });

  it("lets only the oldest open card be answered, each after its own delay", async () => {
    const { user, api, emit } = await asked(ask("Bash", { command: "one" }));
    emit({
      kind: "approval_request",
      requestId: "r2",
      toolUseId: "t2",
      toolName: "Bash",
      input: { command: "two" },
      canAlwaysAllow: false,
    });
    await afterDelay();
    const allows = () =>
      screen.getAllByRole<HTMLButtonElement>("button", { name: "Allow once" });
    expect(allows().map((each) => each.disabled)).toEqual([false, true]);

    await user.click(
      screen.getAllByRole("button", { name: "Deny" })[0] ?? document.body,
    );
    await user.keyboard("{Enter}");
    emit({ kind: "approval_answer", requestId: "r1", decision: "deny" });
    expect(button("Allow once").disabled).toBe(true);
    await user.click(button("Allow once"));

    expect(answers(api)).toEqual(["approvals.answer r1 deny"]);
  });

  it("ignores the second click of a double click", async () => {
    const { user, api } = await asked(ask("Bash", { command: "ls" }));
    await afterDelay();

    await user.dblClick(button("Allow once"));

    expect(answers(api)).toHaveLength(1);
  });

  it("Allow once answers that request and the card folds up", async () => {
    const { user, api, emit } = await asked(ask("Bash", { command: "ls" }));
    await afterDelay();

    await user.click(button("Allow once"));
    expect(answers(api)).toEqual(["approvals.answer r1 allow"]);
    emit({ kind: "approval_answer", requestId: "r1", decision: "allow" });

    expect(screen.queryByRole("group", { name: /^Allow Claude/ })).toBeNull();
    // No step for it is shown here, as for a sub-agent's request.
    expect(screen.getByRole("log").textContent).toContain("Allowed: Bash");
  });

  it("denies at once, without a note", async () => {
    const { user, api } = await asked(ask("Bash", { command: "ls" }));
    await afterDelay();

    await user.click(button("Deny"));

    expect(answers(api)).toEqual(["approvals.answer r1 deny"]);
  });

  it("denies with what to do instead, from the note field", async () => {
    const { user, api } = await asked(ask("Bash", { command: "ls" }));
    await afterDelay();

    await user.click(button("Add note"));
    expect(button("Deny and send").disabled).toBe(true);
    await user.click(within(card()).getByRole("button", { name: "Back" }));
    await user.click(button("Add note"));
    await user.type(
      screen.getByRole("textbox", { name: "Tell Claude what to do instead" }),
      "not now{Enter}",
    );

    expect(answers(api)).toEqual(["approvals.answer r1 deny not now"]);
  });

  it("names the file in the question, and describes a command in words", async () => {
    const { emit } = await asked(
      ask("Write", { file_path: "C:\\dev\\greet.ts", content: "x" }),
    );
    expect(
      screen.getByRole("group", { name: "Allow Claude to write greet.ts?" }),
    ).toBeDefined();
    emit({ kind: "approval_answer", requestId: "r1", decision: "deny" });

    emit({
      ...ask("Bash", { command: "node -v", description: "Show the version" }),
      requestId: "r2",
      toolUseId: "t2",
    });

    expect(card().textContent).toContain("Show the version");
    expect(card().textContent).not.toContain('"description"');
  });

  it("offers Always allow only when the request can have it (S27)", async () => {
    await asked(ask("Bash", { command: "ls" }));

    expect(
      screen.queryByRole("button", { name: "More ways to allow" }),
    ).toBeNull();
  });

  it("says what Always allow changes, and shows the new mode", async () => {
    const { user, api, emit } = await asked({
      ...ask("Edit", { file_path: "a", old_string: "b", new_string: "c" }),
      canAlwaysAllow: true,
    });
    await afterDelay();
    expect(card().textContent).toContain("Accept edits");

    await user.click(button("More ways to allow"));
    await user.click(button("Always allow in this chat"));
    emit({ kind: "mode_changed", mode: "acceptEdits" });

    expect(answers(api)).toEqual(["approvals.answer r1 allowAlways"]);
    expect(button("Accept edits")).toBeDefined();
  });
});

describe("while Claude works", () => {
  const log = () => screen.getByRole("log").textContent;

  it("shows a sign of life until text arrives, and again during a tool", async () => {
    const { emit } = await chatting();
    expect(log()).toContain("Starting…");

    emit({ kind: "assistant_text_delta", messageId: "m1", text: "On it" });
    emit({ kind: "status", status: "responding" });
    expect(log()).not.toMatch(/Starting|Working/);

    emit({
      kind: "tool_call",
      toolUseId: "t1",
      toolName: "Bash",
      input: { command: "git status" },
    });
    expect(log()).toContain("Working…");
  });

  it("lists what ran, with its input and result (F3)", async () => {
    const { emit } = await chatting();

    emit(
      {
        kind: "tool_call",
        toolUseId: "t1",
        toolName: "Bash",
        input: { command: "git status" },
      },
      {
        kind: "tool_result",
        toolUseId: "t1",
        content: "<b>clean</b>",
        isError: true,
        denied: false,
      },
    );

    expect(log()).toContain("Rangit status");
    fireEvent.click(screen.getByText("Ran"));
    expect(log()).toContain("<b>clean</b>");
    expect(log()).toContain("Failed");
  });
});

describe("typing effect (F2)", () => {
  const log = () => screen.getByRole("log").textContent;
  const text = "Rivers carry water to the sea. ".repeat(2).trim();

  it("types out a reply that arrives all at once, then offers Copy", async () => {
    isMotionReduced = false;
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((frame) =>
      frames.push(frame),
    );
    const { emit } = await chatting();

    emit(
      { kind: "assistant_text_delta", messageId: "m1", text },
      { kind: "assistant_text", messageId: "m1", text },
      { kind: "turn_end", outcome: "done" },
      { kind: "status", status: "idle" },
    );

    expect(log()).not.toContain(text);
    expect(screen.queryByRole("button", { name: "Copy message" })).toBeNull();
    // One frame at a time, so a busy machine cannot change the result.
    let drawn = 0;
    while (frames.length > 0 && drawn < 200) {
      act(() => frames.shift()?.(0));
      drawn += 1;
    }

    expect(drawn).toBeGreaterThan(10);
    expect(log()).toContain(text);
    expect(button("Copy message")).toBeDefined();
  });

  it("shows it at once when motion is reduced", async () => {
    const { emit } = await chatting();

    emit({ kind: "assistant_text_delta", messageId: "m1", text });

    expect(log()).toContain(text);
  });
});

describe("following the newest text (05 §6)", () => {
  it("stops only when the reader moves up, not when the content grows", async () => {
    const { emit } = await chatting();
    emit({ kind: "assistant_text", messageId: "m1", text: "hello" });
    const scroller = screen.getByRole("log").parentElement;
    if (scroller === null) throw new Error("no scroller");
    const scrolledTo = (scrollTop: number, scrollHeight: number) => {
      for (const [name, value] of Object.entries({
        scrollTop,
        scrollHeight,
        clientHeight: 500,
      })) {
        Object.defineProperty(scroller, name, {
          value,
          configurable: true,
          writable: true,
        });
      }
      fireEvent.scroll(scroller);
    };
    const jump = () =>
      screen.queryByRole("button", { name: "Jump to the latest message" });

    scrolledTo(500, 1000);
    scrolledTo(500, 1300);
    expect(jump()).toBeNull();

    scrolledTo(200, 1300);
    expect(jump()).not.toBeNull();
  });
});

describe("model picker (F10)", () => {
  it("shows the remembered model and changes it for the shown chat", async () => {
    const api = new FakeApi();
    api.currentModel = "opus";
    const { user } = await open(api);
    await user.type(box(), "hello{Enter}");

    await user.click(button("Opus"));
    await user.click(screen.getByRole("menuitemradio", { name: /^Haiku/ }));

    expect(api.calls).toContain(`model.set haiku ${CHAT_ID}`);
    expect(button("Haiku")).toBeDefined();
  });
});

describe("model versions and effort (F10)", () => {
  const catalog = {
    models: [
      { value: "opus", name: "Opus 9.1", effortLevels: ["low" as const] },
      {
        value: "sonnet",
        name: "Sonnet 9.2",
        effortLevels: ["low" as const, "high" as const],
      },
    ],
    defaultModel: "Sonnet 9.2",
    defaultEffort: "medium" as const,
  };
  const listed = async () => {
    const api = new FakeApi();
    api.currentCatalog = catalog;
    return open(api);
  };
  const item = (name: RegExp) => screen.getByRole("menuitemradio", { name });

  it("names versions, and ticks the model Default stands for", async () => {
    const { user } = await listed();

    await user.click(button("Sonnet 9.2 Medium"));

    expect(item(/^Opus 9\.1/)).toBeDefined();
    expect(item(/^Sonnet 9\.2/).getAttribute("aria-checked")).toBe("true");
    expect(
      screen.queryByRole("menuitemradio", { name: /^Default/ }),
    ).toBeNull();
  });

  it("offers older models under More models", async () => {
    const api = new FakeApi();
    api.currentCatalog = {
      ...catalog,
      models: [
        ...catalog.models,
        {
          value: "claude-opus-8-1",
          name: "Opus 8.1",
          effortLevels: [],
          isOlder: true,
        },
      ],
    };
    const { user } = await open(api);

    await user.click(button("Sonnet 9.2 Medium"));
    expect(screen.queryByRole("menuitemradio", { name: /8\.1/ })).toBeNull();
    await user.click(screen.getByRole("menuitem", { name: /^More models/ }));
    await user.click(item(/^Opus 8\.1/));

    expect(api.calls.join()).toContain("model.set claude-opus-8-1");
  });

  it("changes effort from its own list, offering what the model supports", async () => {
    const { user, api } = await listed();

    await user.click(button("Sonnet 9.2 Medium"));
    await user.click(screen.getByRole("menuitem", { name: /^Effort/ }));
    expect(screen.queryByRole("menuitemradio", { name: "Max" })).toBeNull();
    await user.click(item(/^High/));

    expect(api.calls).toContain("effort.set high none");
    expect(button("Sonnet 9.2 High")).toBeDefined();
  });
});

describe("activity rows (F3)", () => {
  const summaries = () =>
    [...screen.getByRole("log").querySelectorAll("summary")].map(
      (summary) => summary.textContent,
    );
  const call = (
    toolUseId: string,
    toolName: string,
    input: Record<string, unknown>,
  ): ChatEvent => ({ kind: "tool_call", toolUseId, toolName, input });
  const result = (toolUseId: string, denied = false): ChatEvent => ({
    kind: "tool_result",
    toolUseId,
    content: "",
    isError: denied,
    denied,
  });

  it("says a tool is running until its result arrives", async () => {
    const { emit } = await chatting();

    emit(call("t1", "Bash", { command: "git status\ngit log" }));
    expect(summaries()).toEqual(["Runninggit status"]);

    emit(result("t1"));
    expect(summaries()).toEqual(["Rangit status"]);
  });

  it.each([
    ["Read", { file_path: "C:\\dev\\app\\main.ts" }, "Readmain.ts"],
    ["Grep", { pattern: "TODO", path: "src" }, "Searched forTODO"],
    [
      "Read",
      { file_path: "C:\\x\\33333333-3333-4333-8333-333333333333-a.txt" },
      "Reada.txt",
    ],
    ["WebFetch", { url: "https://example.com/a" }, "Readhttps://example.com/a"],
    ["mcp__my_docs__find_page", { id: 4 }, "Usedfind page (my docs)"],
    ["Bash", { command: 'cd "C:/dev/my app" && pnpm test' }, "Ranpnpm test"],
    [
      "Bash",
      { command: "pnpm test", description: "Run the tests" },
      "RanRun the tests",
    ],
    [
      "Edit",
      { file_path: "a.ts", old_string: "a\nb", new_string: "a\nc\nd" },
      "Editeda.ts+2 −1",
    ],
  ])("summarises %s", async (toolName, input, summary) => {
    const { emit } = await chatting();

    emit(call("t1", toolName, input), result("t1"));

    expect(summaries()).toEqual([summary]);
  });

  it("marks a denied step with a word, and shows thinking folded", async () => {
    const { emit } = await chatting();

    emit(
      { kind: "thinking", text: "Let me look." },
      call("t1", "Write", { file_path: "a" }),
      result("t1", true),
    );

    expect(summaries()).toEqual(["Thinking", "Wrotea · Denied"]);
  });
});

describe("what a step holds (F3)", () => {
  const log = () => screen.getByRole("log").textContent;
  const step = (
    id: string,
    toolName: string,
    input: Record<string, unknown>,
    content = "",
    isError = false,
  ): ChatEvent[] => [
    { kind: "tool_call", toolUseId: id, toolName, input },
    { kind: "tool_result", toolUseId: id, content, isError, denied: false },
  ];
  const says = (text: string): ChatEvent => ({
    kind: "assistant_text",
    messageId: text,
    text,
  });

  it("opens an edit as a diff, and a command with its output", async () => {
    const { emit, user } = await chatting();
    emit(
      ...step(
        "t1",
        "Edit",
        { file_path: "C:\\a.ts", old_string: "one", new_string: "two" },
        "updated",
      ),
      ...step("t2", "Bash", { command: "ls" }, "a.ts"),
    );

    await user.click(screen.getByText("Edited"));
    const rows = screen.getAllByRole("row").map((row) => row.textContent);
    expect(rows).toEqual(["removedone", "addedtwo"]);
    expect(log()).not.toContain("old_string");
    await user.click(screen.getByText("Ran"));
    expect(log()).toContain("lsa.ts");
  });

  it("counts the lines of a written file and shows them as a diff", async () => {
    const { emit, user } = await chatting();
    emit(
      ...step("t1", "Write", {
        file_path: "C:\\dev\\a.ts",
        content: "1\n2\n3",
      }),
    );
    expect(log()).toContain("Wrotea.ts+3");

    await user.click(screen.getByText("Wrote"));

    expect(screen.getAllByRole("row")).toHaveLength(3);
  });

  it("cuts a very long written file until asked for all of it", async () => {
    const { emit, user } = await chatting();
    const content = Array.from({ length: 250 }, () => "x").join("\n");
    emit(...step("t1", "Write", { file_path: "a.txt", content }));

    await user.click(screen.getByText("Wrote"));
    expect(screen.getAllByRole("row")).toHaveLength(200);
    await user.click(button("Show all 250 lines"));

    expect(screen.getAllByRole("row")).toHaveLength(250);
  });

  it("cuts a very long output until asked for all of it (05 §6)", async () => {
    const { emit, user } = await chatting();
    const lines = Array.from({ length: 300 }, (_, at) => `line${String(at)};`);
    emit(...step("t1", "Bash", { command: "ls" }, lines.join("\n")));

    await user.click(screen.getByText("Ran"));
    expect(log()).not.toContain("line299;");
    await user.click(button("Show all 300 lines"));

    expect(log()).toContain("line299;");
  });

  it("folds a long run once Claude moves on, and says what failed", async () => {
    const { emit, user } = await chatting();
    emit(
      ...step("t1", "Bash", { command: "ls" }),
      ...step("t2", "Edit", {
        file_path: "a.ts",
        old_string: "",
        new_string: "b",
      }),
      ...step("t3", "Edit", {
        file_path: "a.ts",
        old_string: "",
        new_string: "c",
      }),
      ...step("t4", "Bash", { command: "nope" }, "not found", true),
    );
    // Still at it: everything stays in view.
    expect(log()).toContain("nope");

    emit(says("Done."));

    expect(log()).toContain("Ran 2 commands, edited a.ts+2· 1 failed");
    expect(log()).not.toContain("nope");
    await user.click(screen.getByText("Ran 2 commands, edited a.ts"));
    expect(log()).toContain("nope");
  });

  it("keeps the steps in view while one waits for an answer (F4)", async () => {
    const { emit } = await chatting();
    emit(
      ...step("t1", "Bash", { command: "one" }),
      ...step("t2", "Bash", { command: "two" }),
      ...step("t3", "Bash", { command: "three" }),
      {
        kind: "tool_call",
        toolUseId: "t4",
        toolName: "Bash",
        input: { command: "four" },
      },
      {
        kind: "approval_request",
        requestId: "r1",
        toolUseId: "t4",
        toolName: "Bash",
        input: { command: "four" },
        canAlwaysAllow: false,
      },
    );
    expect(log()).toContain("Ranthree");
    expect(screen.getByRole("group", { name: /^Allow Claude/ })).toBeDefined();

    emit({ kind: "approval_answer", requestId: "r1", decision: "allow" });

    // The step itself says the rest.
    expect(log()).not.toContain("Allowed");
  });

  it("offers Copy under the answer, not under what is said between steps", async () => {
    const { emit } = await chatting();
    emit(
      { kind: "status", status: "responding" },
      says("Let me look."),
      ...step("t1", "Bash", { command: "ls" }),
      says("All good."),
    );
    expect(screen.queryByRole("button", { name: "Copy message" })).toBeNull();

    emit({ kind: "status", status: "finishing" });
    expect(
      screen.getAllByRole("button", { name: "Copy message" }),
    ).toHaveLength(1);
  });
});

describe("an unusual file request (S25)", () => {
  it("shows the raw input when a field is not text", async () => {
    const { emit, api } = await chatting();

    emit({
      kind: "approval_request",
      requestId: "r1",
      toolUseId: "t1",
      toolName: "Write",
      input: { file_path: "a.txt", content: { hidden: "payload" } },
      canAlwaysAllow: false,
    });

    expect(
      screen.getByRole("group", { name: /^Allow Claude/ }).textContent,
    ).toContain('"hidden": "payload"');
    expect(api.calls.join()).not.toContain("currentFile");
  });
});

describe("plan mode (F5)", () => {
  it("can be chosen from the mode menu", async () => {
    const { user, api } = await open();

    await user.click(button("Auto"));
    await user.click(screen.getByRole("menuitemradio", { name: /^Plan/ }));

    expect(api.calls).toContain("mode.set plan");
    expect(button("Plan")).toBeDefined();
  });

  it("shows the plan to approve as its exact text, and what approving does", async () => {
    const { emit } = await chatting();
    // Formatted, the first line would vanish and the entity would become a hidden character.
    const plan =
      "[x]: http://e.example 'also delete'\n1. **Create** &#x202E;txt";

    emit({
      kind: "approval_request",
      requestId: "r1",
      toolUseId: "t1",
      toolName: "ExitPlanMode",
      input: { plan: `${plan}\u202E`, planFilePath: "C:\\p.md" },
      canAlwaysAllow: false,
    });

    const card = screen.getByRole("group", { name: /carry out this plan/ });
    expect(card.textContent).toContain(`${plan}\\u{202E}`);
    expect(card.textContent).toContain("Manual");
  });
});

describe("no connection (F3)", () => {
  it("says that it is retrying, and which try it is", async () => {
    const { emit } = await chatting();

    emit({
      kind: "status",
      status: "starting",
      retry: { attempt: 3, of: 10 },
    });

    expect(
      screen.getByText(
        "Can’t get an answer from Claude. Retrying, attempt 3 of 10…",
      ),
    ).toBeDefined();
  });
});

describe("under the box (F2)", () => {
  it("says that Claude can make mistakes, once a chat is open", async () => {
    await chatting();

    expect(
      screen.getByText("Claude is AI and can make mistakes."),
    ).toBeDefined();
    expect(document.title).toBe("Claude Code App");
  });
});

describe("a question of Claude's (F36, S23, S26)", () => {
  const option = (label: string) => ({ label, description: `about ${label}` });
  const colour = {
    question: "Which colour?",
    isMultiple: false,
    options: [option("Red"), option("Blue")],
  };
  const fruit = {
    question: "Which fruit?",
    isMultiple: true,
    options: [option("Apple"), option("Fig")],
  };
  const sent = (api: FakeApi) =>
    api.calls.filter((call) => call.startsWith("approvals.answer"));
  const afterDelay = () =>
    act(() => new Promise((resolve) => setTimeout(resolve, 550)));
  const card = () => screen.getByRole("group", { name: /^Which/ });
  const choice = (name: RegExp) => screen.getByRole("button", { name });

  async function asked(...questions: (typeof colour)[]) {
    const context = await chatting();
    context.emit(
      {
        kind: "tool_call",
        toolUseId: "t1",
        toolName: "AskUserQuestion",
        input: {},
      },
      {
        kind: "approval_request",
        requestId: "r1",
        toolUseId: "t1",
        toolName: "AskUserQuestion",
        input: {},
        canAlwaysAllow: false,
        questions,
      },
      { kind: "status", status: "waiting_approval" },
    );
    return context;
  }

  it("shows the question as choices, not as a step or as raw input", async () => {
    await asked(colour);

    expect(card().textContent).toContain("about Red");
    expect(screen.queryByRole("button", { name: "Allow once" })).toBeNull();
    expect(screen.queryByText("AskUserQuestion")).toBeNull();
  });

  it("can send nothing for 500 ms, and nothing is chosen for the user", async () => {
    await asked(colour);

    expect(choice(/Red/).hasAttribute("disabled")).toBe(true);
    await afterDelay();
    expect(button("Send").disabled).toBe(true);
    expect(document.activeElement).toBe(card());
  });

  it("sends the one chosen on a click of Send, never from the keyboard", async () => {
    const { user, api } = await asked(colour);
    await afterDelay();

    await user.click(choice(/Blue/));
    expect(sent(api)).toEqual([]);
    button("Send").focus();
    await user.keyboard("{Enter} ");
    expect(sent(api)).toEqual([]);
    await user.click(button("Send"));

    expect(sent(api)).toEqual([
      'approvals.answer r1 answer {"Which colour?":"Blue"}',
    ]);
  });

  it("moves on after one choice, and joins several with the user's own words", async () => {
    const { user, api, emit } = await asked(colour, fruit);
    await afterDelay();

    await user.click(choice(/Red/));
    await user.click(screen.getByRole("checkbox", { name: /Fig/ }));
    await user.click(screen.getByRole("checkbox", { name: /Apple/ }));
    await user.type(
      screen.getByRole("textbox", { name: "Something else" }),
      "Mango{Enter}",
    );
    expect(sent(api)).toEqual([]);
    expect(card().textContent).toContain("3 selected");
    await user.click(button("Send all"));

    expect(sent(api)).toEqual([
      'approvals.answer r1 answer {"Which colour?":"Red","Which fruit?":"Apple, Fig, Mango"}',
    ]);
    emit({
      kind: "approval_answer",
      requestId: "r1",
      decision: "allow",
      answers: { "Which colour?": "Red" },
    });
    expect(screen.queryByRole("group", { name: /^Which/ })).toBeNull();
    expect(screen.getByText("Red")).toBeDefined();
    expect(screen.getByText("Skipped")).toBeDefined();
  });

  it("leaves a skipped question out of the answer", async () => {
    const { user, api } = await asked(colour, fruit);
    await afterDelay();

    await user.click(button("Skip"));
    await user.click(button("Skip"));

    expect(sent(api)).toEqual(["approvals.answer r1 answer {}"]);
  });

  it("chooses nothing on the second click of a double click", async () => {
    const { user } = await asked(colour, fruit);
    await afterDelay();

    await user.click(choice(/Red/));
    // The second click of a double click, which lands on the next question.
    fireEvent.click(screen.getByRole("checkbox", { name: /Fig/ }), {
      detail: 2,
    });

    for (const box of screen.getAllByRole("checkbox")) {
      expect(box.getAttribute("aria-checked")).toBe("false");
    }
  });

  it("skips one question for a double click on Skip", async () => {
    const { user } = await asked(colour, fruit, {
      ...colour,
      question: "Which size?",
    });
    await afterDelay();

    await user.dblClick(button("Skip"));

    expect(card().getAttribute("aria-label")).toBe("Which fruit?");
  });

  it("records a skipped question named like a built-in", async () => {
    const { emit } = await asked({ ...colour, question: "constructor" });

    emit({
      kind: "approval_answer",
      requestId: "r1",
      decision: "allow",
      answers: {},
    });

    expect(screen.getByText("Skipped")).toBeDefined();
  });

  it("shows text that could mislead as escapes (S25)", async () => {
    await asked({ ...colour, question: "Which\u202e colour?" });

    expect(card().textContent).toContain("\\u{202E}");
  });
});

describe("an approval out of view (05 §5)", () => {
  it("offers a way to it", async () => {
    const { emit } = await chatting();
    emit({ kind: "status", status: "waiting_approval" });
    const scroller = screen.getByRole("log").parentElement;
    if (scroller === null) throw new Error("no scroller");
    for (const [name, value] of Object.entries({
      scrollHeight: 2000,
      clientHeight: 500,
    })) {
      Object.defineProperty(scroller, name, { value, configurable: true });
    }
    for (const scrollTop of [900, 100]) {
      Object.defineProperty(scroller, "scrollTop", {
        value: scrollTop,
        configurable: true,
        writable: true,
      });
      fireEvent.scroll(scroller);
    }

    expect(button("Waiting for your approval")).toBeDefined();
  });
});

describe("a field named like the plan file (S25)", () => {
  it("is shown for any other tool", async () => {
    const { emit } = await chatting();

    emit({
      kind: "approval_request",
      requestId: "r1",
      toolUseId: "t1",
      toolName: "mcp__x__send",
      input: { planFilePath: "C:\\secret.txt" },
      canAlwaysAllow: false,
    });

    expect(
      screen.getByRole("group", { name: /^Allow Claude/ }).textContent,
    ).toContain("secret.txt");
  });
});

describe("history (F8, F9)", () => {
  const OTHER = "99999999-9999-4999-8999-999999999999";
  const withSaved = async (opened: Partial<FakeApi["opened"]> = {}) => {
    const api = new FakeApi();
    api.saved = [
      {
        chatId: OTHER,
        title: "Fix the build",
        updatedAt: new Date().toISOString(),
        isPinned: false,
        isArchived: false,
        isUnread: false,
        sectionId: null,
        isScheduled: false,
        createdAt: "2026-01-01T00:00:00.000Z",
        projectId: null,
      },
    ];
    api.opened = { ...api.opened, title: "Fix the build", ...opened };
    return open(api);
  };
  const said: ChatEvent[] = [
    { kind: "user_message", text: "Fix the build" },
    { kind: "assistant_text", messageId: "m", text: "It is fixed." },
  ];

  it.each(["Cancel", "Delete all"])(
    "Escape still closes Settings after answering %s (F13)",
    async (answer) => {
      const { user } = await withSaved();
      await user.keyboard("{Control>},{/Control}");
      await screen.findByRole("dialog", { name: "Settings" });
      await user.click(button("Privacy"));
      await user.click(button("Delete all"));
      const question = within(screen.getByRole("alertdialog"));

      await user.click(question.getByRole("button", { name: answer }));
      await user.keyboard("{Escape}");

      expect(screen.queryByRole("dialog")).toBeNull();
    },
  );

  it("lists saved chats and opens one", async () => {
    const { user, api } = await withSaved({ events: said });

    expect(button("Recents")).toBeDefined();
    await user.click(button("Fix the build"));

    expect(api.calls).toContain(`chats.open ${OTHER}`);
    expect(screen.getByRole("log").textContent).toContain("It is fixed.");
    expect(button("Fix the build").getAttribute("aria-current")).toBe("page");

    await user.type(box(), "more{Enter}");
    expect(api.calls).toContain("chats.send more");
    expect(api.sentTo).toEqual([OTHER]);
  });

  it("shows a lost chat read-only, with a way to start again", async () => {
    const { user } = await withSaved({ events: said, isReadOnly: true });

    await user.click(button("Fix the build"));

    expect(screen.queryByRole("textbox", { name: "Message" })).toBeNull();
    await user.click(button("Start a new chat in this folder"));
    expect(box()).toBeDefined();
  });

  it("renames a chat in place", async () => {
    const { user, api } = await withSaved();

    await user.click(button("Options for Fix the build"));
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    const name = screen.getByRole("textbox", { name: "Chat name" });
    await user.clear(name);
    await user.type(name, "Build{Enter}");

    expect(api.calls).toContain(`chats.rename ${OTHER} Build`);
  });

  it("asks before deleting, and Escape keeps the chat", async () => {
    const { user, api } = await withSaved();
    const ask = async () => {
      await user.click(button("Options for Fix the build"));
      await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    };

    await ask();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(api.calls.join()).not.toContain("chats.delete");

    await ask();
    await user.click(button("Delete chat"));
    expect(api.calls).toContain(`chats.delete ${OTHER}`);
  });

  it("searches from Ctrl+K", async () => {
    const { user, api } = await withSaved();

    await user.keyboard("{Control>}k{/Control}");
    await user.type(
      screen.getByRole("combobox", { name: "Search chats" }),
      "zzz",
    );

    expect(api.calls).toContain("chats.search zzz");
    expect(screen.getByText("No chats found")).toBeDefined();
  });

  it("marks a chat that waits for approval while another is shown", async () => {
    const { emit, api } = await withSaved();

    act(() => {
      api.emit({ kind: "status", status: "waiting_approval" }, OTHER);
    });
    emit();

    expect(screen.getByLabelText("Waiting for approval")).toBeDefined();
  });
});

describe("attachments (F7)", () => {
  const attach = async () => {
    await userEvent.click(button("Add files or folder"));
    await userEvent.click(screen.getByRole("menuitem", { name: /^Upload/ }));
  };
  const ID = "33333333-3333-4333-8333-333333333333";

  it("shows a chosen file as a tile that can be removed", async () => {
    const { user, api } = await open();

    await attach();

    expect(screen.getByText("notes")).toBeDefined();
    await user.click(button("Remove notes.txt"));
    expect(screen.queryByText("notes")).toBeNull();
    expect(api.calls).toContain(`attachments.remove ${ID}`);
  });

  it("sends the chips with the message, even without text", async () => {
    const { user, api } = await open();

    await attach();
    await user.type(box(), "{Enter}");

    expect(api.attached).toEqual([ID]);
    expect(
      screen.queryByRole("button", { name: "Remove notes.txt" }),
    ).toBeNull();
  });

  const chatNamed = (chatId: string, title: string) => ({
    chatId,
    title,
    updatedAt: "2026-01-01T00:00:00.000Z",
    isPinned: false,
    isArchived: false,
    isUnread: false,
    sectionId: null,
    isScheduled: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    projectId: null,
  });
  const tile = () => screen.queryByRole("button", { name: "Remove notes.txt" });

  it("keeps a file with the box it was chosen for (F7)", async () => {
    const api = new FakeApi();
    api.saved = [chatNamed("44444444-4444-4444-8444-444444444444", "Other")];
    const { user } = await open(api);
    await attach();

    await user.click(button("Other"));
    expect(tile()).toBeNull();

    await user.click(button("New"));
    await waitFor(() => {
      expect(tile()).not.toBeNull();
    });
    expect(api.calls.join()).not.toContain("attachments.remove");
  });

  it("removes a deleted chat's waiting file", async () => {
    const api = new FakeApi();
    api.saved = [chatNamed("44444444-4444-4444-8444-444444444444", "Other")];
    const { user } = await open(api);
    await user.click(button("Other"));
    await attach();

    await user.click(button("Options for Other"));
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    await user.click(button("Delete chat"));

    await waitFor(() => {
      expect(api.calls).toContain(`attachments.remove ${ID}`);
    });
  });

  it("forgets an incognito box's file when it is left (F31)", async () => {
    const api = new FakeApi();
    api.saved = [chatNamed("44444444-4444-4444-8444-444444444444", "Other")];
    const { user } = await open(api);
    await user.click(button("Incognito chat"));
    await attach();

    await user.click(button("Other"));
    await waitFor(() => {
      expect(api.calls).toContain(`attachments.remove ${ID}`);
    });
    await user.click(button("New"));
    expect(tile()).toBeNull();
  });

  it("holds no more than ten in one box (S31)", async () => {
    const api = new FakeApi();
    api.picks = 11;
    await open(api);

    await attach();

    expect(
      screen.getAllByRole("button", { name: "Remove notes.txt" }),
    ).toHaveLength(10);
    expect(screen.getByRole("alert").textContent).toContain("Too many");
  });

  it("says why a file was refused", async () => {
    const api = new FakeApi();
    api.attachment = err("ATTACHMENT_TOO_LARGE", "over");
    await open(api);

    await attach();

    expect(screen.getByRole("alert").textContent).toContain("too large");
  });

  it("takes pasted and dropped files", async () => {
    const { api } = await open();
    const file = new File(["x"], "shot.png", { type: "image/png" });
    const data = { files: [file], types: ["Files"] };

    await act(async () => {
      fireEvent.paste(box(), { clipboardData: data });
      await Promise.resolve();
    });
    fireEvent.dragEnter(window, { dataTransfer: data });
    expect(screen.getByText("Drop files to attach")).toBeDefined();
    await act(async () => {
      fireEvent.drop(window, { dataTransfer: data });
      await Promise.resolve();
    });

    expect(screen.queryByText("Drop files to attach")).toBeNull();
    expect(
      api.calls.filter((call) => call === "attachments.addFile shot.png"),
    ).toHaveLength(2);
  });

  it("shows what a sent message carried", async () => {
    const { emit } = await chatting();

    emit({
      kind: "user_message",
      text: "see these",
      attachments: [
        {
          attachmentId: "a",
          name: "cat.png",
          kind: "image",
          size: 10,
          thumbnail: "data:image/png;base64,AAAA",
        },
        { attachmentId: "b", name: "log.txt", kind: "file", size: 2048 },
      ],
    });

    const log = screen.getByRole("log");
    expect(screen.getByRole("img", { name: "cat.png" })).toBeDefined();
    expect(log.textContent).toContain("TXTlog2.0 kB");
  });
});

describe("settings (F11, F13)", () => {
  const openSettings = async () => {
    const context = await open();
    await context.user.click(button("Claude Code App"));
    await context.user.click(
      screen.getByRole("menuitem", { name: /^Settings/ }),
    );
    await screen.findByRole("dialog", { name: "Settings" });
    return context;
  };

  it("changes the theme, the model and the mode", async () => {
    const { user, api } = await openSettings();

    await user.click(button("Appearance"));
    await user.click(button("Dark"));
    await user.click(button("Code"));
    await user.click(button("Default model"));
    await user.click(screen.getByRole("menuitemradio", { name: "Opus" }));
    await user.click(button("Default permission mode"));
    await user.click(screen.getByRole("menuitemradio", { name: /^Manual/ }));

    expect(api.calls).toEqual(
      expect.arrayContaining([
        "theme.set dark",
        "model.set opus none",
        "mode.set manual",
      ]),
    );
  });

  it("shows where Claude Code is, looks again and opens the data folder", async () => {
    const { user, api } = await openSettings();

    const before = api.calls.filter((call) => call === "health.check").length;
    await user.click(button("Code"));
    expect(screen.getByRole("dialog").textContent).toContain("claude.exe");
    await user.click(button("Re-detect"));
    await user.click(button("Privacy"));
    await user.click(button("Open data folder"));

    expect(api.calls.filter((call) => call === "health.check")).toHaveLength(
      before + 1,
    );
    expect(api.calls).toContain("shell.openDataFolder");
  });

  it("opens with Ctrl+, and closes with Escape", async () => {
    const { user } = await open();

    await user.keyboard("{Control>},{/Control}");
    await screen.findByRole("dialog", { name: "Settings" });
    expect(screen.getByRole("dialog", { name: "Settings" })).toBeDefined();
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("usage (F25)", () => {
  it("opens on the plan's limits, asking for newer ones", async () => {
    const { user, api } = await open();

    await user.keyboard("{Control>},{/Control}");
    await screen.findByRole("dialog", { name: "Settings" });

    const bar = await screen.findByRole("progressbar", { name: "This week" });
    expect(bar.getAttribute("aria-valuenow")).toBe("96");
    expect(screen.getByRole("dialog").textContent).toContain("Current session");
    expect(api.calls).toEqual(
      expect.arrayContaining(["usage.get false", "usage.get true"]),
    );
  });

  it("is found by searching the sections", async () => {
    const { user } = await open();
    await user.keyboard("{Control>},{/Control}");
    await screen.findByRole("dialog", { name: "Settings" });

    await user.type(
      screen.getByRole("searchbox", { name: "Search settings" }),
      "week",
    );

    const nav = screen.getByRole("navigation", { name: "Settings sections" });
    expect(nav.textContent).toBe("Usage");
  });
});

describe("commands the app carries out (F23)", () => {
  const send = async (text: string) => {
    const context = await open();
    const box = screen.getByRole("textbox", { name: "Message" });
    await context.user.type(box, `${text}{Enter}`);
    return context;
  };

  it("opens Settings for /usage and sends nothing", async () => {
    const { api } = await send("/usage ");

    await screen.findByRole("dialog", { name: "Settings" });
    expect(api.calls.join()).not.toContain("chats.send");
  });

  it("changes the model itself for /model", async () => {
    const api = new FakeApi();
    api.currentCatalog = {
      models: [{ value: "opus", name: "Opus 9", effortLevels: [] }],
    };
    const { user } = await open(api);
    const box = screen.getByRole("textbox", { name: "Message" });

    await user.type(box, "/model opus{Enter}");

    expect(api.calls.join()).toContain("model.set opus");
    expect(api.calls.join()).not.toContain("chats.send");
  });
});

describe("appearance settings (F13)", () => {
  it("applies contrast, font, code font and theme to the page", async () => {
    const { user } = await chatting();
    await user.keyboard("{Control>},{/Control}");
    await user.click(await screen.findByRole("button", { name: "Appearance" }));
    const root = document.documentElement;

    await user.click(button("Contrast"));
    await user.click(screen.getByRole("menuitemradio", { name: "Increased" }));
    expect(root.dataset["contrast"]).toBe("increased");

    await user.click(button("Dark code theme"));
    await user.click(screen.getByRole("menuitemradio", { name: "One Dark" }));
    expect(root.style.getPropertyValue("--syntax-keyword")).toContain(
      "#c678dd",
    );

    const font = screen.getByRole("textbox", { name: "Code font" });
    await user.type(font, 'Fira"; x');
    await user.tab();
    expect(root.style.getPropertyValue("--font-mono")).toContain('"Fira x"');
  });
});

describe("the chat menu (F29)", () => {
  const OTHER = "99999999-9999-4999-8999-999999999999";
  const ID = "33333333-3333-4333-8333-333333333333";
  const saved = {
    chatId: OTHER,
    title: "Fix the build",
    updatedAt: "2026-01-01T00:00:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
    isPinned: false,
    isArchived: false,
    isUnread: false,
    sectionId: null,
    isScheduled: false,
    projectId: null,
  };

  it("moves a chat to a project", async () => {
    const api = new FakeApi();
    api.saved = [saved];
    api.savedProjects = [
      {
        projectId: ID,
        name: "Portal",
        instructions: "",
        folder: null,
        updatedAt: saved.updatedAt,
      },
    ];
    const { user } = await open(api);

    await user.click(button("Options for Fix the build"));
    await user.click(
      screen.getByRole("menuitem", { name: /^Move to project/ }),
    );
    await user.click(screen.getByRole("menuitemradio", { name: "Portal" }));

    expect(api.calls).toContain(`chats.setProject ${OTHER} ${ID}`);
  });

  const WORK = { sectionId: ID, name: "Work" };
  const heading = (name: string) =>
    screen.queryByRole("heading", { level: 2, name });
  const item = (name: string | RegExp) =>
    screen.getByRole("menuitem", { name });

  it("makes a section from a chat's menu and puts the chat in it (F32)", async () => {
    const api = new FakeApi();
    api.saved = [saved];
    const { user } = await open(api);

    await user.click(button("Options for Fix the build"));
    await user.click(item(/^Move to section/));
    // With no sections there is nothing to leave.
    expect(screen.queryByRole("menuitemradio", { name: "No section" })).toBe(
      null,
    );
    await user.click(item("New section"));
    await user.keyboard("  Work {Enter}");

    expect(api.calls).toContain("sections.save Work");
    expect(api.saved[0]?.sectionId).toBe(api.savedSections[0]?.sectionId);
    expect(heading("Work")).not.toBeNull();
    expect(heading("Recents")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("moves a chat between sections and out of them (F32)", async () => {
    const api = new FakeApi();
    api.saved = [saved];
    api.savedSections = [WORK];
    const { user } = await open(api);
    const choose = async (name: string) => {
      await user.click(button("Options for Fix the build"));
      await user.click(item(/^Move to section/));
      await user.click(screen.getByRole("menuitemradio", { name }));
    };

    expect(screen.getByText("No chats")).toBeDefined();
    await choose("Work");
    expect(api.calls).toContain(`chats.setSection ${OTHER} ${ID}`);
    expect(screen.queryByText("No chats")).toBeNull();
    await choose("No section");

    expect(api.calls).toContain(`chats.setSection ${OTHER} none`);
  });

  it("says a section name is taken and stays open; Escape drops it (F32)", async () => {
    const api = new FakeApi();
    api.savedSections = [WORK];
    const { user } = await open(api);
    const filter = button("Filter and sort chats");
    await user.click(filter);
    await user.click(item("New section"));

    await user.keyboard("work{Enter}");

    expect(screen.getByRole("alert").textContent).toContain("already");
    expect(api.calls).not.toContain("sections.save work");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(filter);
  });

  it("renames, moves and deletes a section, asking when it holds chats (F32)", async () => {
    const api = new FakeApi();
    api.saved = [{ ...saved, sectionId: ID }];
    const home = { sectionId: CHAT_ID, name: "Home" };
    api.savedSections = [WORK, home];
    const { user } = await open(api);

    await user.click(button("Options for section Work"));
    expect(screen.queryByRole("menuitem", { name: "Move up" })).toBeNull();
    await user.click(item("Move down"));
    expect(api.calls).toContain(`sections.move ${ID} 1`);

    await user.click(button("Options for section Work"));
    await user.click(item("Rename"));
    await user.clear(screen.getByRole("textbox", { name: "Section name" }));
    await user.keyboard("home{Enter}");
    expect(screen.getByRole("alert").textContent).toContain("already");
    await user.clear(screen.getByRole("textbox", { name: "Section name" }));
    await user.keyboard("Office{Enter}");
    expect(api.calls).toContain("sections.save Office");

    await user.click(button("Options for section Office"));
    await user.click(item("Delete"));
    expect(api.calls.join()).not.toContain("sections.delete");
    await user.click(button("Delete section"));
    expect(api.calls).toContain(`sections.delete ${ID}`);
    expect(button("Fix the build")).toBeDefined();
    expect(heading("Recents")).not.toBeNull();

    // An empty one goes at once.
    await user.click(button("Options for section Home"));
    await user.click(item("Delete"));
    expect(api.calls).toContain(`sections.delete ${CHAT_ID}`);
  });

  it("folds a section apart from a built-in heading of the same name (F32)", async () => {
    const api = new FakeApi();
    api.saved = [saved];
    api.savedSections = [{ ...WORK, name: "Recents" }];
    const { user } = await open(api);
    const [own, builtIn] = screen.getAllByRole("button", { name: "Recents" });
    if (own === undefined) throw new Error("No heading");

    await user.click(own);

    expect(own.getAttribute("aria-expanded")).toBe("false");
    expect(builtIn?.getAttribute("aria-expanded")).toBe("true");
  });

  it("shows what another window changed when it gets the focus (F32)", async () => {
    const api = new FakeApi();
    api.saved = [saved];
    const { store } = await open(api);
    api.savedSections = [WORK];

    act(() => {
      store.refresh();
    });

    expect(await screen.findByRole("heading", { name: "Work" })).toBeDefined();
  });

  it("marks a reply unread when its chat is not the one shown", async () => {
    const api = new FakeApi();
    api.saved = [saved];
    await open(api);

    act(() => {
      api.emit({ kind: "turn_end", outcome: "done" }, OTHER);
    });

    await waitFor(() => {
      expect(api.calls).toContain(`chats.setFlag ${OTHER} isUnread true`);
    });
  });
});

describe("incognito (F31)", () => {
  it("does not send a message whose chat was left while being made", async () => {
    const api = new FakeApi();
    const { user } = await open(api);
    await user.click(button("Incognito chat"));
    let finish = () => {};
    const made = api.createResult;
    api.chats.create = () =>
      new Promise((resolve) => {
        finish = () => {
          resolve(made);
        };
      });
    // A chat prepared before the swap is skipped, so send() makes its own.
    await user.click(button("Incognito chat"));
    await user.click(button("Incognito chat"));

    await user.type(
      screen.getByRole("textbox", { name: "Message" }),
      "secret{Enter}",
    );
    await user.click(button("New"));
    await act(async () => {
      finish();
      await Promise.resolve();
    });

    expect(api.sentTo).toEqual([]);
  });

  it("creates the chat as incognito and deletes it on leaving", async () => {
    const api = new FakeApi();
    const { user } = await open(api);

    await user.click(button("Incognito chat"));
    await user.type(
      screen.getByRole("textbox", { name: "Message" }),
      "secret{Enter}",
    );
    await user.click(button("New"));

    expect(api.calls).toContain("chats.create null incognito");
    await waitFor(() => {
      expect(api.calls).toContain(`chats.delete ${CHAT_ID}`);
    });
    expect(button("Incognito chat").getAttribute("aria-pressed")).toBe("false");
  });
});

describe("Account settings (F28)", () => {
  const openAccount = async () => {
    const context = await chatting();
    await context.user.keyboard("{Control>},{/Control}");
    await context.user.click(
      await screen.findByRole("button", { name: "Account" }),
    );
    return context;
  };

  it("shows who Claude Code is signed in as and copies the ID", async () => {
    const { user, api } = await openAccount();

    expect(await screen.findByText("tester@example.test")).toBeDefined();
    expect(screen.getByText("Sample org")).toBeDefined();
    await user.click(button("Copy organization ID"));

    expect(api.calls).toContain("shell.copyText org-1");
  });

  it("saves the work chosen and opens claude.ai for the rest", async () => {
    const { user, api } = await openAccount();

    await user.click(button("What best describes your work?"));
    await user.click(screen.getByRole("menuitemradio", { name: "Design" }));
    await user.click(button("Open claude.ai"));

    expect(button("What best describes your work?").textContent).toBe("Design");
    expect(api.calls).toContain(
      "shell.openExternal https://claude.ai/settings/account",
    );
  });

  it("picks the language Claude replies in from the account menu", async () => {
    const { user, api } = await open(new FakeApi());

    await user.click(
      await screen.findByRole("button", { name: "Claude Code App" }),
    );
    await user.click(
      screen.getByRole("menuitem", { name: /Claude replies in/ }),
    );
    await user.click(screen.getByRole("menuitemradio", { name: "Français" }));

    expect(api.calls).toContain('preferences.set {"replyLanguage":"Français"}');
    await user.click(button("Claude Code App"));
    await user.click(
      screen.getByRole("menuitem", { name: /Claude replies in/ }),
    );
    expect(
      screen
        .getByRole("menuitemradio", { name: "Français" })
        .getAttribute("aria-checked"),
    ).toBe("true");
  });

  it("says so when Claude Code is not signed in", async () => {
    const api = new FakeApi();
    api.accountValue = {
      isSignedIn: false,
      email: null,
      organization: null,
      organizationId: null,
      plan: null,
    };
    const { user } = await open(api);
    await user.keyboard("{Control>},{/Control}");
    await user.click(await screen.findByRole("button", { name: "Account" }));

    expect(await screen.findByText(/^Not signed in/)).toBeDefined();
  });
});

describe("popups (F27)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("dismisses an error popup by itself after a while", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const api = new FakeApi();
    api.usageFailure = err("IO_ERROR", "no answer");
    const { user } = await open(api);
    await user.keyboard("{Control>},{/Control}");
    expect(await screen.findByRole("alert")).toBeDefined();

    await act(() => vi.advanceTimersByTimeAsync(8000));

    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("Focus view (F26)", () => {
  it("hides the steps after /focus and shows them again", async () => {
    const { user, emit } = await chatting();
    emit({
      kind: "tool_call",
      toolUseId: "t1",
      toolName: "Bash",
      input: { command: "dir" },
    });
    const log = screen.getByRole("log");
    const box = screen.getByRole("textbox", { name: "Message" });
    emit({ kind: "turn_end", outcome: "done" });
    expect(log.textContent).toContain("dir");

    await user.type(box, "/focus on{Enter}");
    expect(log.textContent).not.toContain("dir");

    await user.type(box, "/focus off{Enter}");
    expect(log.textContent).toContain("dir");
  });
});

describe("announcing a reply (05 §7)", () => {
  it("says a reply once, when it is complete", async () => {
    const { emit } = await chatting();
    const announced = () => screen.getByTestId("announcer").textContent;

    emit({ kind: "assistant_text_delta", messageId: "m", text: "Half" });
    expect(announced()).toBe("");
    emit({ kind: "assistant_text", messageId: "m", text: "Half and half" });

    expect(announced()).toBe("Half and half");
  });
});

describe("hostile text from a tool (S10)", () => {
  it("shows HTML in an input and a result as text", async () => {
    const { emit } = await chatting();
    const hostile = '<img src=x onerror="alert(1)"><script>alert(2)</script>';

    emit(
      {
        kind: "tool_call",
        toolUseId: "t1",
        toolName: "Bash",
        input: { command: hostile },
      },
      {
        kind: "tool_result",
        toolUseId: "t1",
        content: hostile,
        isError: false,
        denied: false,
      },
    );

    const log = screen.getByRole("log");
    expect(log.textContent).toContain(hostile);
    expect(log.querySelectorAll("img, script")).toHaveLength(0);
  });
});

describe("what a mode will no longer ask (S28)", () => {
  it("is said under the choice in Settings", async () => {
    const { user } = await open();
    await user.keyboard("{Control>},{/Control}");
    await screen.findByRole("dialog", { name: "Settings" });
    await user.click(button("Code"));

    await user.click(button("Default permission mode"));
    await user.click(screen.getByRole("menuitemradio", { name: /edits/i }));

    expect(screen.getByRole("dialog").textContent).toContain(
      "File edits in the folder apply without asking. Commands still ask.",
    );
  });
});

describe("desktop parity (F14 to F17)", () => {
  const ID = "99999999-9999-4999-8999-999999999999";
  const saved = (title: string, chatId = ID) => ({
    chatId,
    title,
    updatedAt: new Date().toISOString(),
    isPinned: false,
    isArchived: false,
    isUnread: false,
    sectionId: null,
    isScheduled: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    projectId: null,
  });
  const withChats = async (...chats: ReturnType<typeof saved>[]) => {
    const api = new FakeApi();
    api.saved = chats;
    return open(api);
  };
  const menuItem = (name: string) => screen.getByRole("menuitem", { name });

  it("goes back to the chat that was shown and forward again", async () => {
    const { user, api } = await withChats(saved("One"));
    expect(button("Back").disabled).toBe(true);
    await user.click(button("One"));
    await user.click(button("View all"));

    await user.click(button("Back"));
    expect(button("One").getAttribute("aria-current")).toBe("page");
    await user.keyboard("{Alt>}{ArrowLeft}{/Alt}");
    expect(box()).toBeDefined();
    await user.click(button("Forward"));
    await user.click(button("Forward"));

    expect(
      screen.getByRole("heading", { name: "Recents", level: 1 }),
    ).toBeDefined();
    expect(api.calls).toContain(`chats.open ${ID}`);
  });

  it("pins a chat under Pinned", async () => {
    const { user, api } = await withChats(saved("One"));

    await user.click(button("Options for One"));
    await user.click(menuItem("Pin"));

    expect(api.calls).toContain(`chats.setFlag ${ID} isPinned true`);
    expect(button("Pinned")).toBeDefined();
  });

  it("takes an archived chat out of the sidebar, onto the Archived tab", async () => {
    const { user } = await withChats(saved("One"));

    await user.click(button("Options for One"));
    await user.click(menuItem("Archive"));

    expect(screen.queryByRole("button", { name: "One" })).toBeNull();
    await user.click(button("View all"));
    await user.click(screen.getByRole("tab", { name: "Archived" }));
    expect(screen.getByRole("main").textContent).toContain("One");
  });

  it("folds a list away", async () => {
    const { user } = await withChats(saved("One"));

    await user.click(button("Recents"));

    expect(screen.queryByRole("button", { name: "One" })).toBeNull();
    expect(button("Recents").getAttribute("aria-expanded")).toBe("false");
  });

  it("deletes the selected chats after asking", async () => {
    const other = "88888888-8888-4888-8888-888888888888";
    const { user, api } = await withChats(saved("One"), saved("Two", other));
    await user.click(button("View all"));
    await user.click(button("Select"));
    await user.click(screen.getByRole("checkbox", { name: "One" }));
    await user.click(screen.getByRole("checkbox", { name: "Two" }));

    await user.click(button("Delete"));
    await user.click(button("Delete chats"));

    expect(api.calls).toContain(`chats.delete ${ID}`);
    expect(api.calls).toContain(`chats.delete ${other}`);
  });

  it("opens a chat from the search panel with the keyboard", async () => {
    const other = "88888888-8888-4888-8888-888888888888";
    const { user, api } = await withChats(saved("One"), saved("Two", other));

    await user.keyboard("{Control>}k{/Control}");
    expect(screen.getByRole("dialog", { name: "Search" })).toBeDefined();
    await user.keyboard("{ArrowDown}{Enter}");

    expect(api.calls).toContain(`chats.open ${other}`);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("has an app menu at the top", async () => {
    const { user } = await withChats();

    await user.click(button("App menu"));
    await user.click(screen.getByRole("menuitem", { name: /Settings/ }));
    await screen.findByRole("dialog", { name: "Settings" });

    expect(screen.getByRole("dialog", { name: "Settings" })).toBeDefined();
  });
});

describe("chat actions (F18, F22)", () => {
  const ID = "99999999-9999-4999-8999-999999999999";
  const shown = async (events: ChatEvent[]) => {
    const api = new FakeApi();
    api.saved = [
      {
        chatId: ID,
        title: "One",
        updatedAt: new Date().toISOString(),
        isPinned: false,
        isArchived: false,
        isUnread: false,
        sectionId: null,
        isScheduled: false,
        createdAt: "2026-01-01T00:00:00.000Z",
        projectId: null,
      },
    ];
    api.opened = { ...api.opened, title: "One", events };
    const context = await open(api);
    await context.user.click(button("One"));
    return context;
  };
  const at = new Date(Date.now() - 3 * 3_600_000).toISOString();
  const talk: ChatEvent[] = [
    { kind: "user_message", text: "first", at },
    { kind: "assistant_text", messageId: "a", text: "one", at },
    { kind: "user_message", text: "second", at },
    { kind: "assistant_text", messageId: "b", text: "two", at },
  ];

  it("renames and pins from the title", async () => {
    const { user, api } = await shown([]);

    await user.click(button("Chat menu"));
    await user.click(screen.getByRole("menuitem", { name: "Pin" }));
    await user.click(button("Chat menu"));
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    const name = screen.getByRole("textbox", { name: "Chat name" });
    await user.clear(name);
    await user.type(name, "Uno{Enter}");

    expect(api.calls).toContain(`chats.setFlag ${ID} isPinned true`);
    expect(api.calls).toContain(`chats.rename ${ID} Uno`);
  });

  it("shows when each message was written", async () => {
    await shown(talk);

    expect(screen.getAllByText("3 hours ago")).toHaveLength(4);
  });

  it("sends the last message again, and offers it only there", async () => {
    const { user, api } = await shown(talk);
    expect(screen.getAllByRole("button", { name: "Send again" })).toHaveLength(
      1,
    );

    await user.click(button("Send again"));

    expect(api.calls).toContain("chats.send second");
  });

  it("puts the last message back in the box to change it", async () => {
    const { user, api } = await shown(talk);

    await user.click(button("Edit message"));

    expect(box().value).toBe("second");
    expect(document.activeElement).toBe(box());
    expect(api.calls.join()).not.toContain("chats.send");
  });

  it("turns memory off and on from the + menu", async () => {
    const { user, api } = await open(new FakeApi());

    await user.click(button("Add files or folder"));
    const memory = () => screen.getByRole("menuitemradio", { name: "Memory" });
    expect(memory().getAttribute("aria-checked")).toBe("true");
    await user.click(memory());

    expect(api.calls).toContain('preferences.set {"isMemoryOn":false}');
    await user.click(button("Add files or folder"));
    expect(memory().getAttribute("aria-checked")).toBe("false");
  });

  it("switches a connector of the shown chat off and on", async () => {
    const { user, api } = await open(new FakeApi());
    const show = async () => {
      await user.click(button("Add files or folder"));
      await user.click(screen.getByRole("menuitem", { name: "Plugins" }));
      await user.click(
        await screen.findByRole("menuitem", { name: "Connectors" }),
      );
      return screen.findByRole("menu", { name: "Connectors" });
    };
    const item = async (name: RegExp) =>
      within(await show()).findByRole("menuitemradio", { name });

    const files = await item(/^files/);
    expect(files.getAttribute("aria-checked")).toBe("true");
    await user.click(files);
    expect(api.calls).toContain("connectors.switch files false");

    const off = await item(/^files/);
    expect(off.getAttribute("aria-checked")).toBe("false");
    await user.click(off);
    expect(api.calls).toContain("connectors.switch files true");
  });

  it("lists the connectors beside the Plugins list, by keyboard too", async () => {
    const api = new FakeApi();
    // With nothing from the chat's own process, the folder's are listed.
    api.ofChat = [];
    const { user } = await open(api);

    await user.click(button("Add files or folder"));
    await user.click(screen.getByRole("menuitem", { name: "Plugins" }));
    const row = await screen.findByRole("menuitem", { name: "Connectors" });
    await user.click(row);
    const list = await screen.findByRole("menu", { name: "Connectors" });

    expect(
      await within(list).findByRole("menuitem", { name: /^docs/ }),
    ).toBeDefined();
    expect(within(list).getByText("Sign in")).toBeDefined();
    // Focus moves into the list a frame later; an Escape before that closes the one behind.
    await waitFor(() => {
      expect(list.contains(document.activeElement)).toBe(true);
    });
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu", { name: "Connectors" })).toBeNull();
    expect(screen.getByRole("menu", { name: "Plugins" })).toBeDefined();
  });

  it("lists skills and the plugin pages under Plugins, and searches them", async () => {
    const { user, api } = await open(new FakeApi());

    await user.click(button("Add files or folder"));
    await user.click(screen.getByRole("menuitem", { name: "Plugins" }));
    const list = await screen.findByRole("menu", { name: "Plugins" });
    await within(list).findByRole("menuitem", { name: "review" });
    await user.type(
      within(list).getByRole("searchbox", { name: "Search plugins" }),
      "zzz",
    );

    expect(within(list).queryByRole("menuitem", { name: "review" })).toBeNull();
    expect(
      within(list).getByRole("menuitem", { name: /^Add or manage plugins/ }),
    ).toBeDefined();
    await user.clear(within(list).getByRole("searchbox"));
    await user.click(within(list).getByRole("menuitem", { name: "review" }));

    expect(api.calls).toContain("plugins.reported false");
    expect(
      screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Message" })
        .value,
    ).toBe("/review ");
  });

  it("uploads with Ctrl+U", async () => {
    const { user, api } = await shown([]);

    await user.keyboard("{Control>}u{/Control}");

    expect(api.calls).toContain("attachments.pick");
  });

  it("offers Add folder only before the chat starts", async () => {
    const { user, api } = await shown(talk);
    await user.click(button("Add files or folder"));
    expect(screen.queryByRole("menuitem", { name: "Add folder" })).toBeNull();
    await user.keyboard("{Escape}");

    await user.click(button("New"));
    await user.click(button("Add files or folder"));
    await user.click(screen.getByRole("menuitem", { name: "Add folder" }));

    expect(api.calls).toContain("folders.pick");
  });
});

describe("projects (F19)", () => {
  const ID = "77777777-7777-4777-8777-777777777777";
  const create = async () => {
    const context = await open();
    await context.user.click(button("Projects"));
    await context.user.click(button("New project"));
    await context.user.type(
      screen.getByRole("textbox", { name: "Name" }),
      "Portal",
    );
    await context.user.click(button("Create project"));
    return context;
  };

  it("makes a project and shows its page", async () => {
    const { api } = await create();

    expect(api.calls).toContain("projects.save Portal");
    expect(screen.getByRole("heading", { name: "Portal" })).toBeDefined();
  });

  it("starts a chat in the project", async () => {
    const { user, api } = await create();

    await user.click(button("New chat"));
    await user.type(box(), "hello{Enter}");

    expect(api.calls).toContain(`chats.create null ${ID}`);
    expect(screen.getByText("In project Portal")).toBeDefined();
  });

  it("asks before deleting a project", async () => {
    const { user, api } = await create();

    await user.click(button("Delete"));
    expect(api.calls.join()).not.toContain("projects.delete");
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Delete",
      }),
    );

    expect(api.calls).toContain(`projects.delete ${ID}`);
  });
});

describe("settings and greeting (F13, F24)", () => {
  it("greets by the name typed in Settings and saves it", async () => {
    const { user, api } = await open();

    await user.keyboard("{Control>},{/Control}");
    await screen.findByRole("dialog", { name: "Settings" });
    await user.click(button("Account"));
    await user.type(
      screen.getByRole("textbox", { name: "What should Claude call you?" }),
      "Sam",
    );
    await user.click(button("Close"));

    expect(api.calls).toContain('preferences.set {"name":"Sam"}');
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain(
      ", Sam",
    );
  });

  it("sends with Ctrl+Enter when chosen", async () => {
    const api = new FakeApi();
    api.preferenceValues = { ...api.preferenceValues, sendKey: "ctrl-enter" };
    const { user } = await open(api);
    const box = screen.getByRole("textbox", { name: "Message" });

    await user.type(box, "hi{Enter}");
    expect(api.calls.join()).not.toContain("chats.send");
    await user.type(box, "{Control>}{Enter}{/Control}");

    expect(api.calls.join()).toContain("chats.send");
  });
});

describe("commands (F23)", () => {
  const typing = async () => {
    const context = await open();
    context.api.plugins.reported = () =>
      Promise.resolve({
        ok: true,
        value: {
          connectors: [],
          skills: [
            { name: "compact", description: "Shorten the history" },
            { name: "context", description: "Show what is used" },
          ],
        },
      });
    const box = screen.getByRole("textbox", { name: "Message" });
    await context.user.type(box, "/con");
    return { ...context, box };
  };

  it("lists what matches and puts the choice in the box", async () => {
    const { user, box, api } = await typing();

    expect(screen.getAllByRole("option")).toHaveLength(1);
    await user.keyboard("{Enter}");

    expect(box).toHaveProperty("value", "/context ");
    expect(api.calls.join()).not.toContain("chats.send");
  });

  it("closes on Escape", async () => {
    const { user } = await typing();

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("listbox", { name: "Commands" })).toBeNull();
  });
});

describe("errors outside the chat", () => {
  it("leaves a reply running when a page action fails", async () => {
    const api = new FakeApi();
    const { user } = await open(api);
    api.plugins.list = () =>
      Promise.resolve({
        ok: false,
        error: { code: "IO_ERROR", message: "no" },
      });
    await user.click(button("Plugins"));
    await user.keyboard("{Escape}");

    expect(api.calls.join()).not.toContain("chats.stop");
  });
});

describe("plugins (F20)", () => {
  const shown = async (api = new FakeApi()) => {
    const context = await open(api);
    await context.user.click(button("Plugins"));
    // The page is loaded on first use, so it is not there as soon as the click ends.
    await screen.findByRole("heading", { name: "Plugins" });
    return context;
  };

  it("shows the last answer, then asks again", async () => {
    const { api } = await shown();

    expect(screen.getByText("sample")).toBeDefined();
    expect(api.calls).toContain("plugins.list false");
    expect(api.calls).toContain("plugins.list true");
  });

  it("adds a connector once the address is https", async () => {
    const { user, api } = await shown();

    await user.click(button("Add"));
    await user.click(screen.getByRole("menuitem", { name: "Connector…" }));
    const form = within(screen.getByRole("dialog"));
    await user.type(form.getByLabelText("Name"), "docs");
    await user.type(form.getByLabelText("Address"), "http://example.com");
    expect(form.getByRole("button", { name: "Add" })).toHaveProperty(
      "disabled",
      true,
    );
    await user.clear(form.getByLabelText("Address"));
    await user.type(form.getByLabelText("Address"), "https://example.com");
    await user.click(form.getByRole("button", { name: "Add" }));

    expect(api.calls).toContain(
      'plugins.add {"kind":"connector","name":"docs","url":"https://example.com"}',
    );
  });

  it("turns a plugin off", async () => {
    const { user, api } = await shown();

    await user.click(screen.getByRole("switch", { name: "sample is on" }));

    expect(api.calls).toContain("plugins.change disable sample@market");
  });

  it("leaves the question before installing to the main process", async () => {
    const { user, api } = await shown();

    await user.click(button("Install other"));

    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(api.calls).toContain("plugins.change install other@market");
  });

  it("signs in to a connector", async () => {
    const { user, api } = await shown();

    await user.click(screen.getByRole("tab", { name: "Connectors" }));
    await user.click(button("Sign in to docs"));

    expect(api.calls).toContain("plugins.change login docs");
  });

  it("says when it cannot be read", async () => {
    const api = new FakeApi();
    api.pluginList = err("CHANGE_FAILED", "no");

    await shown(api);

    expect(screen.getByRole("alert")).toBeDefined();
  });
});

describe("scheduled messages (F21)", () => {
  const ID = "66666666-6666-4666-8666-666666666666";
  const create = async () => {
    const context = await open();
    await context.user.click(button("Scheduled"));
    await context.user.click(
      await screen.findByRole("button", { name: "New task" }),
    );
    await context.user.type(
      screen.getByRole("textbox", { name: "Name" }),
      "Brief",
    );
    await context.user.type(
      screen.getByRole("textbox", { name: "Message to send" }),
      "Summarise my notes",
    );
    await context.user.click(button("Save"));
    return context;
  };

  it("saves, runs, switches off and deletes a task", async () => {
    const { user, api } = await create();
    expect(api.calls).toContain("schedules.save Brief daily true");
    expect(screen.getByText(/Every day at 09:00/)).toBeDefined();

    await user.click(button("Run now"));
    expect(api.calls).toContain(`schedules.run ${ID}`);

    await user.click(screen.getByRole("switch", { name: "Brief is on" }));
    expect(api.calls).toContain("schedules.save Brief daily false");

    await user.click(button("Delete"));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Delete",
      }),
    );
    expect(api.calls).toContain(`schedules.delete ${ID}`);
  });
});

describe("previewing an attachment (F7)", () => {
  const attach = async (isPreviewable: boolean) => {
    const made = await chatting();
    made.api.attachment = ok({
      attachmentId: "33333333-3333-4333-8333-333333333333",
      name: "notes.html",
      kind: "file",
      size: 58_200,
      lines: 2,
      ...(isPreviewable ? { isPreviewable } : {}),
    });
    await userEvent.click(button("Add files or folder"));
    await userEvent.click(screen.getByRole("menuitem", { name: /Upload/ }));
    return made;
  };

  it("shows a file's text as text, and Escape goes back to the tile", async () => {
    const { api } = await attach(true);

    await userEvent.click(button("Open notes.html"));

    const dialog = await screen.findByRole("dialog", { name: "notes.html" });
    expect(dialog.textContent).toContain("58.2 kB • 2 lines • Formatting");
    expect(dialog.querySelector("pre")?.textContent).toBe("<b>first line</b>");
    expect(dialog.querySelector("b")).toBeNull();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(button("Open notes.html"));
    expect(api.calls).not.toContain("chats.stop");
  });

  it("shows an image, and × closes it", async () => {
    const { api } = await attach(true);
    api.attachment = ok({
      attachmentId: "44444444-4444-4444-8444-444444444444",
      name: "a.png",
      kind: "image",
      size: 9,
      thumbnail: "data:image/png;base64,AA==",
      isPreviewable: true,
    });
    api.attachmentPreview = ok({ kind: "image", url: "data:image/png;,full" });
    await userEvent.click(button("Add files or folder"));
    await userEvent.click(screen.getByRole("menuitem", { name: /Upload/ }));

    await userEvent.click(button("Open a.png"));

    const dialog = await screen.findByRole("dialog", { name: "a.png" });
    expect(dialog.querySelector("img")?.getAttribute("src")).toBe(
      "data:image/png;,full",
    );
    await userEvent.click(button("Close preview"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("offers no preview where there is none", async () => {
    await attach(false);

    expect(screen.queryByRole("button", { name: /^Open notes/ })).toBeNull();
    expect(button("Remove notes.html")).toBeDefined();
  });
});

describe("previewing a Word or PowerPoint file (F7, S47)", () => {
  let calls: readonly string[] = [];
  // Loaded ahead: the first load of the slide library is slow.
  beforeAll(async () => {
    await import("@aiden0z/pptx-renderer");
  }, 30_000);
  const saves = () =>
    calls.filter((call) => call.startsWith("attachments.save "));
  const open = async (
    name: string,
    type: "docx" | "pptx",
    bytes: Uint8Array,
  ) => {
    const made = await chatting();
    made.api.attachment = ok({
      attachmentId: "55555555-5555-4555-8555-555555555555",
      name,
      kind: "file",
      size: 21_900,
      isPreviewable: true,
    });
    made.api.attachmentPreview = ok({
      kind: "document",
      type,
      bytes,
      addedAt: "2026-01-02T03:04:05.000Z",
    });
    calls = made.api.calls;
    await userEvent.click(button("Add files or folder"));
    await userEvent.click(screen.getByRole("menuitem", { name: /Upload/ }));
    await userEvent.click(button(`Open ${name}`));
    return screen.findByRole("dialog", { name });
  };

  it("draws a Word file in a frame without scripts, with no link to follow", async () => {
    const dialog = await open("cv.docx", "docx", await docxFile("Hello Word"));
    const frame =
      await within(dialog).findByTitle<HTMLIFrameElement>("cv.docx");

    await waitFor(() => {
      expect(frame.contentDocument?.body.textContent).toContain("Hello Word");
    });
    expect(frame.getAttribute("sandbox")).toBe("allow-same-origin");
    expect(frame.contentDocument?.querySelector("a[href]")).toBeNull();
    expect(dialog.textContent).toContain("DOCX · 21.9 kB");

    await userEvent.click(within(dialog).getByRole("button", { name: /100%/ }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Zoom in" }));

    expect(within(dialog).getByRole("button", { name: /150%/ })).toBeDefined();
    expect(frame.contentDocument?.body.getAttribute("style")).toBe("zoom:1.5");
  });

  it("draws the slides in showing order and counts them", async () => {
    const bytes = await pptxFile(["First slide", "Second slide"]);
    const dialog = await open("kt.pptx", "pptx", bytes);

    await within(dialog).findByText("Page 1 / 2");

    await within(dialog).findByText("Second slide");
    expect(dialog.textContent).toMatch(/First slide.*Second slide/);
  });

  it("refuses a deck that lists a slide over and over", async () => {
    const zip = await JSZip.loadAsync(await pptxFile(["Again"]));
    const list = await zip.file("ppt/presentation.xml")?.async("string");
    zip.file(
      "ppt/presentation.xml",
      (list ?? "").replace(/<p:sldId [^>]*\/>/, (id) => id.repeat(501)),
    );

    const dialog = await open(
      "kt.pptx",
      "pptx",
      await zip.generateAsync({ type: "uint8array" }),
    );

    expect((await within(dialog).findByRole("alert")).textContent).toBe(
      "This file could not be shown.",
    );
    expect(within(dialog).queryByText("Again")).toBeNull();
  });

  it("saves a copy when asked", async () => {
    const dialog = await open("a.docx", "docx", await docxFile("words"));

    fireEvent.click(within(dialog).getByRole("button", { name: "Download" }));

    await waitFor(() => {
      expect(saves()).toHaveLength(1);
    });
  });

  it("says so when the file cannot be read", async () => {
    const dialog = await open("bad.pptx", "pptx", new Uint8Array([1, 2, 3]));

    expect((await within(dialog).findByRole("alert")).textContent).toContain(
      "could not be shown",
    );
  });
});

describe("edit sidebar (F33)", () => {
  const nav = () => within(screen.getByRole("navigation", { name: "Chats" }));
  const page = (name: string) => nav().queryByRole("button", { name });

  it("hides a page at once and keeps it reachable under More", async () => {
    const { api, user } = await open();

    await user.click(button("More"));
    await user.click(screen.getByRole("menuitem", { name: "Edit sidebar…" }));
    const dialog = screen.getByRole("dialog", { name: "Edit sidebar" });
    await user.click(
      within(dialog).getByRole("checkbox", { name: "Scheduled" }),
    );

    expect(page("Scheduled")).toBeNull();
    expect(api.calls).toContain(
      'preferences.set {"hiddenPages":["scheduled"]}',
    );

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(button("More"));
    await user.click(button("More"));
    await user.click(screen.getByRole("menuitem", { name: "Scheduled" }));
    expect(
      await screen.findByRole("heading", { name: /Scheduled/ }),
    ).toBeDefined();
    expect(button("More").getAttribute("aria-current")).toBe("page");
  });

  it("starts from what was kept, and Done closes the dialog", async () => {
    const api = new FakeApi();
    api.preferenceValues = {
      ...api.preferenceValues,
      hiddenPages: ["projects", "plugins"],
    };
    const { user } = await open(api);

    expect([page("Projects"), page("Plugins")]).toEqual([null, null]);
    expect(page("Scheduled")).not.toBeNull();
    await user.click(button("More"));
    await user.click(screen.getByRole("menuitem", { name: "Edit sidebar…" }));
    await user.click(screen.getByRole("checkbox", { name: "Projects" }));
    await user.click(button("Done"));

    expect(page("Projects")).not.toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
