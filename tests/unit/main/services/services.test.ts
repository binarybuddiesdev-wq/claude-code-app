import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ChatHistory } from "../../../../src/main/services/chat-history";
import { FileAttachments } from "../../../../src/main/attachments/files";
import { FileChatStore } from "../../../../src/main/store/chat-store";
import { DefaultSessionManager } from "../../../../src/main/claude/manager";
import { FileProjectStore } from "../../../../src/main/store/project-store";
import { ChatService } from "../../../../src/main/services/chat-service";
import { FolderService } from "../../../../src/main/services/folder-service";
import { HealthService } from "../../../../src/main/services/health-service";
import { err, ok, type Result } from "../../../../src/shared/errors";
import {
  FakeDialogs,
  FakeEventSink,
  FakeFolderStore,
  FakeLocator,
  FakeSetupStamp,
  FakeWorkspace,
  FakeTimers,
  FakeClock,
  FakeTextFiles,
  FakeSettingsStore,
  FakeTerminalSessions,
} from "../../../fakes/fake-ports";
import { FakeLogger } from "../../../fakes/fake-logger";
import { fakeTransports } from "../../../fakes/fake-transport";

describe("HealthService", () => {
  it.each([
    ["2.1.347", false],
    ["2.1.355", false],
    ["3.0.0", false],
    ["2.1.346", true],
    ["2.0.999", true],
    ["1.9.9", true],
  ])("version %s outdated: %s (F12)", async (version, isOutdated) => {
    const locator = new FakeLocator();
    locator.result = { ok: true, value: { path: "p", version } };

    expect(await new HealthService(locator).check()).toEqual({
      ok: true,
      value: { path: "p", version, isOutdated },
    });
  });

  it("passes CLAUDE_NOT_FOUND on", async () => {
    const locator = new FakeLocator();
    locator.result = err("CLAUDE_NOT_FOUND", "gone");

    expect(await new HealthService(locator).check()).toBe(locator.result);
  });
});

describe("FolderService", () => {
  const setup = () => {
    const store = new FakeFolderStore();
    const dialogs = new FakeDialogs();
    return { store, dialogs, service: new FolderService(store, dialogs) };
  };

  it("returns null when the dialog is cancelled", async () => {
    expect(await setup().service.pick()).toEqual({ ok: true, value: null });
  });

  it("adds the picked folder, untrusted, without the store's timestamp", async () => {
    const { service, dialogs } = setup();
    dialogs.folder = "C:\\dev\\my-project";

    const picked = await service.pick();

    expect(picked).toEqual({
      ok: true,
      value: {
        folderId: picked.ok ? picked.value?.folderId : undefined,
        name: "my-project",
        path: "C:\\dev\\my-project",
        trusted: false,
      },
    });
  });

  it("names a drive root by its path", async () => {
    const { service, dialogs } = setup();
    dialogs.folder = "D:\\";

    expect(await service.pick()).toMatchObject({ value: { name: "D:\\" } });
  });

  it("lists the ten most recent first (F1)", async () => {
    const { service, store } = setup();
    for (let index = 0; index < 12; index += 1) {
      await store.upsert(`C:\\p${String(index)}`, `p${String(index)}`);
    }

    const recent = await service.listRecent();

    expect(recent.ok && recent.value.map((folder) => folder.name)).toEqual([
      "p11",
      "p10",
      "p9",
      "p8",
      "p7",
      "p6",
      "p5",
      "p4",
      "p3",
      "p2",
    ]);
  });

  it("takes a removed folder off the lists, and picking it brings it back", async () => {
    const { service, dialogs, store } = setup();
    dialogs.folder = "C:\\a";
    const picked = await service.pick();
    const id = picked.ok ? (picked.value?.folderId ?? "") : "";

    await service.trust(id);
    await service.remove(id);

    expect(await service.list()).toEqual({ ok: true, value: [] });
    // Its chats and tasks can still find it.
    expect(await store.get(id)).toMatchObject({ ok: true });
    await store.upsert("C:\\a", "a");
    expect(await service.list()).toMatchObject({ value: [{ folderId: id }] });
    // Trust went with the removal (S29).
    expect(await store.get(id)).toMatchObject({ value: { trusted: false } });
  });

  it("records trust", async () => {
    const { service, dialogs } = setup();
    dialogs.folder = "C:\\a";
    const picked = await service.pick();
    const id = picked.ok ? (picked.value?.folderId ?? "") : "";

    expect(await service.trust(id)).toMatchObject({ value: { trusted: true } });
    expect(await service.trust("nope")).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
  });
});

/** What Claude Code answers once its start-up scripts have ended. */
function sayReady(transport: { say: (message: unknown) => void }): void {
  for (const response of [
    { models: [] },
    { applied: { model: "claude-a", effort: null } },
  ]) {
    transport.say({
      type: "control_response",
      response: { subtype: "success", request_id: "x", response },
    });
  }
}

describe("ChatService with the real session manager", () => {
  /** `isQuick`: each process says at once that it is ready. */
  async function setup(path = "C:\\dev\\app", isQuick = true) {
    const made: string[] = [];
    const store = new FakeFolderStore();
    const locator = new FakeLocator();
    const sink = new FakeEventSink();
    const { factory, started } = fakeTransports();
    const answering: typeof factory = (start) => {
      const transport = factory(start);
      const spoken = started.at(-1);
      const write = transport.write.bind(transport);
      transport.write = (line) => {
        write(line);
        if (isQuick && line.includes('"initialize"')) {
          queueMicrotask(() => {
            if (spoken !== undefined) sayReady(spoken);
          });
        }
      };
      return transport;
    };
    const executables: string[] = [];
    const manager = new DefaultSessionManager(
      (executable) => {
        executables.push(executable);
        return answering;
      },
      new FakeLogger(),
      new FakeTimers(),
    );
    const workspace = new FakeWorkspace();
    const files = new FakeTextFiles();
    const projects = new FileProjectStore(
      join(mkdtempSync(join(tmpdir(), "projects-")), "projects.json"),
      new FakeClock(),
    );
    const chatStore = new FileChatStore(
      mkdtempSync(join(tmpdir(), "history-")),
    );
    const history = new ChatHistory(chatStore, new FakeClock(), sink);
    const settings = new FakeSettingsStore();
    const attachments = new FileAttachments(
      mkdtempSync(join(tmpdir(), "attached-")),
      () => "data:thumb",
      { now: () => new Date() },
    );
    const stamp = new FakeSetupStamp();
    const terminals = new FakeTerminalSessions();
    const restart = () =>
      new ChatService({
        madeSince: () => Promise.resolve(made),
        clock: new FakeClock(),
        sessions: terminals,
        setup: stamp,
        attachments,
        folders: store,
        projects,
        workspace,
        settings,
        files,
        locator,
        manager,
        sink,
        history,
      });
    const service = restart();
    const added = await store.upsert(path, "app");
    const folderId = added.ok ? added.value.folderId : "";
    const create = async () => {
      await store.setTrusted(folderId);
      const chat = await service.create(folderId);
      if (!chat.ok) throw new Error(chat.error.message);
      await service.settled();
      return chat.value.chatId;
    };
    return {
      made,
      stamp,
      terminals,
      store,
      projects,
      settings,
      locator,
      sink,
      started,
      executables,
      manager,
      service,
      folderId,
      workspace,
      files,
      history,
      chatStore,
      create,
      restart,
      attachments,
    };
  }

  const TERMINAL = "99999999-9999-4999-8999-999999999999";
  const copied = {
    title: "From the terminal",
    folder: "C:\\dev\\app",
    events: [
      { kind: "user_message" as const, text: "old" },
      { kind: "assistant_text" as const, messageId: "m", text: "reply" },
    ],
    firstAt: undefined,
    lastAt: undefined,
    size: 10,
    mtimeMs: 1,
  };

  /** A chat as the import leaves it, in a setup of its own. */
  async function imported(wantedFolder: string | null = null) {
    const context = await setup();
    context.terminals.found.set(TERMINAL, copied);
    const chatId = crypto.randomUUID();
    await context.chatStore.import(
      {
        chatId,
        sessionId: crypto.randomUUID(),
        title: copied.title,
        folderId: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        mode: "auto",
        model: "default",
        effort: "default",
        sessionLost: false,
        isPinned: false,
        isArchived: false,
        isUnread: false,
        isScheduled: false,
        projectId: null,
        sectionId: null,
        importedFrom: TERMINAL,
        copyOf: { sessionId: TERMINAL, size: 10, mtimeMs: 1 },
        wantedFolder,
      },
      copied.events,
    );
    return { ...context, chatId };
  }

  it("starts nothing for an imported chat until its first message, then a copy (F34)", async () => {
    const { service, started, chatId } = await imported();

    await service.open(chatId);
    expect(started).toHaveLength(0);
    await service.send(chatId, "go on");

    expect(started[0]?.start).toMatchObject({
      forkFrom: TERMINAL,
      isResume: false,
    });
  });

  it("copies it again when the terminal session has grown (F34)", async () => {
    const context = await imported();
    const { service, chatId, terminals, chatStore, started } = context;
    await service.open(chatId);
    terminals.found.set(TERMINAL, {
      ...copied,
      events: [{ kind: "user_message", text: "newer" }],
      size: 20,
    });

    expect(await service.send(chatId, "go on")).toMatchObject({
      error: { code: "CHAT_CHANGED" },
    });
    expect(started).toHaveLength(0);
    expect(await chatStore.events(chatId)).toMatchObject({
      value: [{ text: "newer" }],
    });
    expect(await service.send(chatId, "go on")).toMatchObject({ ok: true });
  });

  it("stays readable when the terminal session is gone (F9, F34)", async () => {
    const { service, chatId, terminals, started } = await imported();
    terminals.found.clear();

    const opened = await service.open(chatId);

    expect(opened).toMatchObject({ value: { isReadOnly: true } });
    expect(opened.ok && opened.value.events).toContainEqual(
      expect.objectContaining({ code: "SESSION_LOST" }),
    );
    expect(started).toHaveLength(0);
  });

  it("waits for a chosen and trusted folder (F34, S29, S46)", async () => {
    const { service, chatId, folderId, store, started } =
      await imported("C:\\old\\place");

    expect(await service.open(chatId)).toMatchObject({
      value: { isReadOnly: true, wantedFolder: "C:\\old\\place" },
    });
    expect((await service.send(chatId, "hi")).ok).toBe(false);
    expect(await service.setFolder(chatId, folderId)).toMatchObject({
      error: { code: "FOLDER_NOT_TRUSTED" },
    });
    await store.setTrusted(folderId);
    await service.setFolder(chatId, folderId);
    await service.open(chatId);
    await service.send(chatId, "hi");

    expect(started.at(-1)?.start).toMatchObject({
      cwd: "C:\\dev\\app",
      forkFrom: TERMINAL,
    });
  });

  const grown = {
    ...copied,
    events: [{ kind: "user_message" as const, text: "newer" }],
    size: 20,
  };

  it("uses the mode chosen while the terminal session was checked (S23, F34)", async () => {
    const { service, chatId, terminals, started } = await imported();
    await service.open(chatId);
    const stamp = terminals.stamp.bind(terminals);
    terminals.stamp = async (id) => {
      await service.setMode("manual");
      return stamp(id);
    };

    await service.send(chatId, "go on");

    expect(started.at(-1)?.start.mode).toBe("manual");
  });

  it("starts nothing for a chat deleted during that check", async () => {
    const { service, chatId, terminals, started } = await imported();
    await service.open(chatId);
    let deleted: Promise<unknown> = Promise.resolve();
    const stamp = terminals.stamp.bind(terminals);
    terminals.stamp = (id) => {
      deleted = service.delete(chatId);
      return stamp(id);
    };

    expect((await service.send(chatId, "go on")).ok).toBe(false);
    await deleted;
    expect(started).toHaveLength(0);
  });

  it("does not copy it again over a reply that is on its way (F34)", async () => {
    const { service, chatId, terminals, chatStore } = await imported();
    await service.open(chatId);
    await service.send(chatId, "go on");
    terminals.found.set(TERMINAL, grown);

    await service.open(chatId);
    const second = await service.send(chatId, "again");

    expect(second).toMatchObject({ error: { code: "SESSION_BUSY" } });
    expect(await chatStore.events(chatId)).toMatchObject({
      value: [{ text: "old" }, { text: "reply" }, { text: "go on" }],
    });
  });

  it("does not copy it again while a message's files are being placed (F34)", async () => {
    const context = await imported();
    const { service, chatId, terminals, chatStore, attachments } = context;
    await service.open(chatId);
    vi.spyOn(attachments, "place").mockImplementation(async () => {
      // As a real copy does: the click comes while it is running.
      await Promise.resolve();
      terminals.found.set(TERMINAL, grown);
      await service.open(chatId);
      return { ok: true, value: { images: [], files: [], summaries: [] } };
    });

    await service.send(chatId, "go on", [crypto.randomUUID()]);

    expect(await chatStore.events(chatId)).toMatchObject({
      value: [{ text: "old" }, { text: "reply" }, { text: "go on" }],
    });
  });

  it("starts again from the new copy after a first turn that was stopped (F34)", async () => {
    const { service, chatId, terminals, started } = await imported();
    await service.open(chatId);
    await service.send(chatId, "go on");
    // Claude Code took it and failed: the process stays, without a word said.
    started[0]?.say({ type: "system", subtype: "init" });
    started[0]?.say({ type: "result", subtype: "error", is_error: true });
    terminals.found.set(TERMINAL, grown);

    await service.open(chatId);
    await service.send(chatId, "once more");

    expect(started).toHaveLength(2);
    expect(started[0]?.isKilled).toBe(true);
  });

  it("forgets the terminal session once there is a reply, whatever came first (F34)", async () => {
    const context = await imported("C:\\old\\place");
    const { service, chatId, folderId, store, started, chatStore } = context;
    await store.setTrusted(folderId);
    await service.setFolder(chatId, folderId);
    await service.open(chatId);
    await service.send(chatId, "go on");
    started[0]?.say({ type: "system", subtype: "init" });
    await service.forgetFolder(folderId);
    await store.setTrusted(folderId);
    await service.send(chatId, "and on");
    started.at(-1)?.say({
      type: "assistant",
      message: { id: "m2", content: [{ type: "text", text: "yes" }] },
    });
    await service.settled();

    expect(await chatStore.get(chatId)).toMatchObject({
      value: { copyOf: null },
    });
  });

  it("keeps nothing of an incognito chat (F31)", async () => {
    const { service, started, chatStore, attachments } = await setup();
    const discard = vi.spyOn(attachments, "discard");
    const made = await service.create(null, null, true);
    const chatId = made.ok ? made.value.chatId : "";

    await service.send(chatId, "secret");

    expect(started[0]?.start.isIncognito).toBe(true);
    expect(await chatStore.list()).toEqual({ ok: true, value: [] });
    expect(await service.delete(chatId)).toMatchObject({ ok: true });
    expect(discard).toHaveBeenCalledWith(chatId);
    expect(await service.send(chatId, "again")).toMatchObject({ ok: false });
  });

  it("reports a removal that failed and tries again (F31)", async () => {
    const { service, attachments } = await setup();
    const made = await service.create(null, null, true);
    const chatId = made.ok ? made.value.chatId : "";
    const discard = vi
      .spyOn(attachments, "discard")
      .mockResolvedValueOnce(err("IO_ERROR", "held"));

    expect(await service.delete(chatId)).toMatchObject({ ok: false });
    await service.close();

    expect(discard.mock.calls.filter(([id]) => id === chatId)).toHaveLength(2);
  });

  it("refuses an untrusted folder and starts no process (S29)", async () => {
    const { service, folderId, started } = await setup();

    expect(await service.create(folderId)).toMatchObject({
      error: { code: "FOLDER_NOT_TRUSTED" },
    });
    expect(started).toHaveLength(0);
  });

  it("suggests files only from an open chat's own folder (F45)", async () => {
    const context = await setup();
    context.files.found = ["a.ts"];
    const chatId = await context.create();

    expect(await context.service.files(chatId, "a")).toEqual({
      ok: true,
      value: ["a.ts"],
    });
    expect(context.files.listed).toEqual(["C:\\dev\\app a"]);
    expect(await context.service.files("nope", "a")).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
  });

  it("refuses an unknown folder and an unknown chat", async () => {
    const { service } = await setup();

    for (const result of [
      await service.create("nope"),
      await service.send("nope", "hi"),
      service.stop("nope"),
    ]) {
      expect(result).toMatchObject({ error: { code: "NOT_FOUND" } });
    }
  });

  it("runs a chat with no folder in the app's workspace (F1)", async () => {
    const context = await setup();

    const chat = await context.service.create(null);
    if (!chat.ok) throw new Error(chat.error.message);
    await context.service.send(chat.value.chatId, "hi");

    expect(new Set(context.locator.asked)).toEqual(new Set(["C:\\workspace"]));
    expect(context.started[0]?.start).toMatchObject({ cwd: "C:\\workspace" });
  });

  it("passes on a workspace that cannot be made", async () => {
    const context = await setup();
    context.workspace.result = err("IO_ERROR", "denied");

    expect(await context.service.create(null)).toBe(context.workspace.result);
  });

  it("starts claude.exe before the first message", async () => {
    const context = await setup();

    await context.create();

    await context.service.settled();

    expect(context.started).toHaveLength(2);
    expect(context.started.flatMap((t) => t.written).join()).not.toContain(
      '"type":"user"',
    );
  });

  it("never has more than two processes that had no message", async () => {
    const context = await setup();

    const first = await context.create();
    await context.service.create(null);
    await context.service.settled();

    expect(context.started.map((t) => t.isKilled)).toEqual([
      true,
      true,
      false,
      false,
    ]);
    // Its chat stays: another window may be about to send to it (F29).
    expect(await context.service.send(first, "hi")).toMatchObject({ ok: true });
  });

  describe("the pool of waiting chats (02 §3)", () => {
    const alive = (started: { isKilled: boolean }[]) =>
      started.filter((each) => !each.isKilled).length;

    it("has two processes started from the first request", async () => {
      const { service, started } = await setup();

      await service.create(null);
      await service.settled();

      expect(alive(started)).toBe(2);
    });

    it("does not keep the window waiting while a spare is made", async () => {
      const { service, attachments, started } = await setup();
      const real = attachments.folder.bind(attachments);
      let made = 0;
      vi.spyOn(attachments, "folder").mockImplementation((chatId) =>
        ++made === 1 ? real(chatId) : new Promise(() => undefined),
      );

      expect(await service.create(null)).toMatchObject({ ok: true });
      expect(started).toHaveLength(1);
    });

    it("starts the spare only once the first is ready", async () => {
      const { service, started } = await setup(undefined, false);
      await service.create(null);
      expect(started).toHaveLength(1);

      sayReady(started[0] ?? { say: () => undefined });
      await vi.waitFor(() => {
        expect(started).toHaveLength(2);
      });
    });

    it("starts a spare at once when New takes it before it was started", async () => {
      const { service, started } = await setup(undefined, false);
      const first = await service.create(null);
      const held = first.ok ? first.value.chatId : "";
      await service.send(held, "hi");

      const next = await service.create(null);

      expect(next.ok && next.value.chatId).not.toBe(held);
      expect(started).toHaveLength(2);
    });

    it("starts nothing once the app is quitting (S22)", async () => {
      const { service, started, manager } = await setup();
      const first = await service.create(null);
      await service.settled();
      // A message starts the pool filling, and the app is quit meanwhile.
      await service.send(first.ok ? first.value.chatId : "", "hi");

      service.shutDown();
      await manager.disposeAll();
      await service.create(null);
      await service.settled();

      expect(started.filter((each) => !each.isKilled)).toEqual([]);
    });

    it("takes a removed folder's waiting processes away (S29)", async () => {
      const { service, store, folderId, started, create } = await setup();
      await create();

      await store.setRemoved(folderId);
      await service.forgetFolder(folderId);
      await service.settled();

      expect(
        started.filter((t) => !t.isKilled && t.start.cwd === "C:\\dev\\app"),
      ).toEqual([]);
      expect(await service.create(folderId)).toMatchObject({
        error: { code: "FOLDER_NOT_TRUSTED" },
      });
    });

    const IN_FOLDER = "C:\\dev\\app";
    const running = <T extends { isKilled: boolean; start: { cwd: string } }>(
      all: T[],
    ) => all.filter((t) => !t.isKilled && t.start.cwd === IN_FOLDER);

    it("lets no chat of a removed folder start again until it is trusted (S29)", async () => {
      const context = await setup();
      const { service, store, folderId, started, create } = context;
      const chatId = await create();
      await service.send(chatId, "hi");

      await store.setRemoved(folderId);
      await service.forgetFolder(folderId);
      await service.settled();

      expect(running(started)).toEqual([]);
      expect(await service.send(chatId, "again")).toMatchObject({
        error: { code: "FOLDER_NOT_TRUSTED" },
      });
      expect(await service.open(chatId)).toMatchObject({
        value: { isReadOnly: true },
      });
      expect(running(started)).toEqual([]);

      await store.upsert(IN_FOLDER, "app");
      await store.setTrusted(folderId);
      expect(await service.send(chatId, "once more")).toMatchObject({
        ok: true,
      });
    });

    it("starts nothing for a chat made while its folder was removed (S29)", async () => {
      const context = await setup();
      const { service, store, folderId, started, attachments } = context;
      await store.setTrusted(folderId);
      const real = attachments.folder.bind(attachments);
      vi.spyOn(attachments, "folder").mockImplementationOnce(async (id) => {
        await store.setRemoved(folderId);
        await service.forgetFolder(folderId);
        return real(id);
      });

      await service.create(folderId);
      await service.settled();

      expect(running(started)).toEqual([]);
    });

    it("opens a chat read-only when its folder is removed meanwhile (S29)", async () => {
      const context = await setup();
      const { service, store, folderId, started, create } = context;
      const { attachments, manager } = context;
      const chatId = await create();
      await service.send(chatId, "hi");
      started[0]?.say({
        type: "assistant",
        message: { id: "m1", content: [{ type: "text", text: "Done" }] },
      });
      await service.settled();
      // As after a restart: the chat is in the history, not yet in memory.
      const reopened = context.restart();
      const real = attachments.folder.bind(attachments);
      vi.spyOn(attachments, "folder").mockImplementationOnce(async (id) => {
        await store.setRemoved(folderId);
        await reopened.forgetFolder(folderId);
        return real(id);
      });
      // The first service's own process is not what is looked at.
      await manager.disposeAll();

      const opened = await reopened.open(chatId);
      await reopened.settled();

      expect(running(started)).toEqual([]);
      expect(opened).toMatchObject({ value: { isReadOnly: true } });
    });

    it("resumes a chat whose first reply was cut off by removing its folder", async () => {
      const context = await setup();
      const { service, store, folderId, started, create } = context;
      const chatId = await create();
      await service.send(chatId, "hi");
      // Claude Code has the session now; no word of the reply yet.
      started[0]?.say({ type: "system", subtype: "init" });

      await store.setRemoved(folderId);
      await service.forgetFolder(folderId);
      await store.upsert(IN_FOLDER, "app");
      await store.setTrusted(folderId);
      await service.send(chatId, "again");

      expect(running(started).at(-1)?.start.isResume).toBe(true);
    });

    it("tells a spare still being made about a new model", async () => {
      const { service, settings, started } = await setup();
      await service.create(null);
      await service.settled();
      const real = settings.get.bind(settings);
      let reads = 0;
      // Changed while the second new one is being made; the first is not waiting yet.
      vi.spyOn(settings, "get").mockImplementation(async () => {
        reads += 1;
        if (reads === 3) await service.setModel("opus", null);
        return real();
      });

      await service.dropWaiting();
      await service.settled();

      const alive = started.filter((t) => !t.isKilled);
      expect(alive).toHaveLength(2);
      for (const each of alive) {
        const isOpus =
          each.start.model === "opus" ||
          each.written.join().includes("set_model");
        expect(isOpus).toBe(true);
      }
    });

    it("drops the old processes at once when a plugin changes", async () => {
      const { service, started } = await setup();
      await service.create(null);
      await service.settled();

      const dropping = service.dropWaiting();

      expect(started.slice(0, 2).map((t) => t.isKilled)).toEqual([true, true]);
      await dropping;
    });

    it("never gives two requests the same waiting chat", async () => {
      const { service } = await setup();
      await service.create(null);
      await service.settled();

      const [one, two] = await Promise.all([
        service.create(null),
        service.create(null),
      ]);

      expect(one.ok && two.ok && one.value.chatId !== two.value.chatId).toBe(
        true,
      );
    });

    it("never hands out an incognito chat that has had its message", async () => {
      const { service } = await setup();
      const made = service.create(null, null, true);
      const first = await made;
      const held = first.ok ? first.value.chatId : "";
      // Sent while the pool is being filled.
      const filling = service.create(null, null, true, held);
      await service.send(held, "secret");
      await filling;
      await service.settled();

      const next = await service.create(null, null, true);

      expect(next.ok && next.value.chatId).not.toBe(held);
    });

    it("hands New the spare and starts another as soon as one is used", async () => {
      const { service, started, manager } = await setup();
      const first = await service.create(null);
      const held = first.ok ? first.value.chatId : "";
      await service.send(held, "hi");
      await service.settled();
      expect(alive(started)).toBe(3);

      const next = await service.create(null);
      const chatId = next.ok ? next.value.chatId : "";

      expect(chatId).not.toBe(held);
      expect(manager.find(chatId)?.state).toBe("idle");
      expect(started).toHaveLength(3);
    });

    it("replaces both for another folder", async () => {
      const { service, started, create } = await setup();
      await service.create(null);
      await service.settled();

      await create();

      expect(started.map((t) => t.isKilled)).toEqual([
        true,
        true,
        false,
        false,
      ]);
    });

    it("has a plain spare beside an incognito chat", async () => {
      const { service, started } = await setup();

      await service.create(null, null, true);
      await service.settled();

      expect(started.map((t) => t.start.isIncognito)).toEqual([true, false]);
    });

    const again = async (
      service: ChatService,
      held: string,
      folderId: string | null = null,
    ) => {
      const made = await service.create(folderId, null, false, held);
      return made.ok && made.value.chatId === held;
    };

    it("is used again while it still fits", async () => {
      const { service, started } = await setup();
      const first = await service.create(null);
      const held = first.ok ? first.value.chatId : "";
      await service.settled();

      expect(await again(service, held)).toBe(true);
      expect(started.map((t) => t.isKilled)).toEqual([false, false]);
    });

    it("is not used once it has had a message", async () => {
      const { service } = await setup();
      const first = await service.create(null);
      const held = first.ok ? first.value.chatId : "";
      await service.send(held, "hi");

      expect(await again(service, held)).toBe(false);
    });

    it("is not used when its process ended, the folder differs or the instructions changed", async () => {
      const context = await setup();
      const { service, started, settings } = context;
      const make = async () => {
        const made = await service.create(null);
        return made.ok ? made.value.chatId : "";
      };
      const ended = await make();
      started[0]?.exit({ code: 0, signal: null });
      expect(await again(service, ended)).toBe(false);

      const other = await make();
      expect(await again(service, other, crypto.randomUUID())).toBe(false);

      const old = await make();
      settings.preferences = {
        ...settings.preferences,
        instructions: "Be brief",
      };
      expect(await again(service, old)).toBe(false);
    });

    it("is not used once plugins or settings changed outside the app", async () => {
      const { service, stamp } = await setup();
      const first = await service.create(null);
      const held = first.ok ? first.value.chatId : "";
      stamp.value = "2";

      expect(await again(service, held)).toBe(false);
    });

    it("is outside the limit while it waits, and inside it once used", async () => {
      const { service, manager, create } = await setup();
      const used: string[] = [];
      for (let index = 0; index < 3; index += 1) {
        const chatId = await create();
        await service.send(chatId, "hi");
        used.push(chatId);
      }

      const spare = await create();

      expect(
        [...used, spare].map((id) => manager.find(id) !== undefined),
      ).toEqual([true, true, true, true]);
    });

    it("is replaced when a plugin changes", async () => {
      const { service, started } = await setup();
      const first = await service.create(null);
      const held = first.ok ? first.value.chatId : "";

      await service.settled();

      await service.dropWaiting();
      await service.settled();

      expect(started.map((t) => t.isKilled)).toEqual([
        true,
        true,
        false,
        false,
      ]);
      expect(await again(service, held)).toBe(false);
    });
  });

  it("never stops a chat that has had a message", async () => {
    const context = await setup();
    const used = await context.create();
    await context.service.send(used, "hi");

    await context.create();

    expect(context.started[0]?.isKilled).toBe(false);
  });

  it("warms only the newest choice when creates overlap", async () => {
    const context = await setup();

    const [older, newer] = await Promise.all([
      context.service.create(null),
      context.service.create(null),
    ]);
    await context.service.settled();

    expect(context.started).toHaveLength(2);
    expect(older.ok && newer.ok).toBe(true);
    if (!newer.ok) return;
    await context.service.send(newer.value.chatId, "hi");
    await context.service.settled();
    // The message went to a waiting one, and one more took its place.
    expect(context.started).toHaveLength(3);
    expect(context.started[0]?.written.join()).toContain("hi");
  });

  it("sends an answer to the chat's pending request, once (S24)", async () => {
    const context = await setup();
    const chatId = await context.create();
    await context.service.send(chatId, "hi");
    context.started[0]?.say({
      type: "control_request",
      request_id: "r1",
      request: {
        subtype: "can_use_tool",
        tool_name: "Bash",
        input: { command: "ls" },
        tool_use_id: "t1",
      },
    });
    const allow = { behavior: "allow" } as const;

    expect(context.service.answer("other", "r1", allow).ok).toBe(false);
    expect(context.service.answer(chatId, "r2", allow).ok).toBe(false);
    expect(context.service.answer(chatId, "r1", allow).ok).toBe(true);
    expect(context.service.answer(chatId, "r1", allow).ok).toBe(false);
    expect(context.started[0]?.written.at(-1)).toContain('"behavior":"allow"');
  });

  it("tells a new chat the name and the work (F28)", async () => {
    const context = await setup();
    context.settings.preferences.name = "Sam";
    context.settings.preferences.work = "Design";

    await context.create();

    expect(context.started[0]?.start.instructions).toBe(
      "The user wants to be called Sam.\n\nThe user's work: Design.",
    );
  });

  it("starts chats without memory once it is turned off (F22)", async () => {
    const context = await setup();
    await context.create();
    context.settings.preferences.isMemoryOn = false;

    await context.create();

    expect(context.started.map((t) => t.start.isMemoryOff)).toEqual([
      false,
      false,
      true,
      true,
    ]);
  });

  const turnOff = async (context: Awaited<ReturnType<typeof setup>>) => {
    context.settings.preferences.isMemoryOn = false;
    await context.service.useMemory();
  };

  it("does not send through the process started ahead with memory on (F22)", async () => {
    const context = await setup();
    const chatId = await context.create();

    await turnOff(context);
    await context.service.send(chatId, "hi");

    const sentTo = context.started.filter((t) =>
      t.written.join().includes('"type":"user"'),
    );
    expect(sentTo.map((t) => t.start.isMemoryOff)).toEqual([true]);
    expect(context.started[0]?.isKilled).toBe(true);
  });

  it("shows the documents made while it answered, after the turn (F41)", async () => {
    const folder = mkdtempSync(join(tmpdir(), "made-"));
    const context = await setup(folder);
    const chatId = await context.create();
    writeFileSync(join(folder, "sum.csv"), "a,b");
    context.made.push(join(folder, "sum.csv"));
    await context.service.send(chatId, "make it");

    context.started[0]?.say({ type: "result", is_error: false, result: "" });

    await expect
      .poll(() => context.sink.events.map((each) => each.event))
      .toContainEqual(
        expect.objectContaining({
          kind: "made_files",
          files: [expect.objectContaining({ name: "sum.csv" })],
        }),
      );
  });

  it("copies nothing for a chat deleted while it answers (F41)", async () => {
    const context = await setup();
    const chatId = await context.create();
    const folder = mkdtempSync(join(tmpdir(), "made-"));
    writeFileSync(join(folder, "sum.csv"), "a,b");
    context.made.push(join(folder, "sum.csv"));
    await context.service.send(chatId, "make it");

    await context.service.delete(chatId);

    const kinds = context.sink.events.map((each) => each.event.kind);
    expect(kinds).not.toContain("made_files");
  });

  it("removes a deleted chat only after every copy of it has ended (F41)", async () => {
    const context = await setup();
    const chatId = await context.create();
    let open: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (open = resolve));
    let isCopied = false;
    const keep = vi
      .spyOn(FileAttachments.prototype, "keep")
      .mockImplementation(async () => {
        await gate;
        isCopied = true;
        return err("IO_ERROR", "slow");
      });
    context.made.push("C:\\dev\\app\\sum.csv");
    await context.service.send(chatId, "one");
    context.started[0]?.say({ type: "result", is_error: false, result: "" });
    await expect.poll(() => keep.mock.calls.length).toBe(1);
    // A second end of a turn must not hide the first copy from the delete.
    context.started[0]?.say({ type: "result", is_error: false, result: "" });
    let wasCopiedFirst = false;
    const deleting = context.service.delete(chatId).then(() => {
      wasCopiedFirst = isCopied;
    });
    open();
    await deleting;

    expect(wasCopiedFirst).toBe(true);
    keep.mockRestore();
  });

  it("shows a saved chat nothing from a folder an incognito chat worked in (F31, F41)", async () => {
    const context = await setup();
    const saved = await context.create();
    await context.store.setTrusted(context.folderId);
    const hidden = await context.service.create(context.folderId, null, true);
    if (!hidden.ok) throw new Error(hidden.error.message);
    await context.service.settled();
    const keep = vi.spyOn(FileAttachments.prototype, "keep");
    context.made.push("C:\\dev\\app\\private.csv");
    await context.service.send(saved, "one");
    await context.service.send(hidden.value.chatId, "secret");

    for (const transport of context.started) {
      transport.say({ type: "result", is_error: false, result: "" });
    }
    await expect.poll(() => context.service.isBusy(saved)).toBe(false);

    expect(keep.mock.calls.map(([chatId]) => chatId)).not.toContain(saved);
    keep.mockRestore();
  });

  it("starts nothing when the app quits while cards are being made (S22)", async () => {
    const context = await setup();
    const chatId = await context.create();
    let open: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (open = resolve));
    const keep = vi
      .spyOn(FileAttachments.prototype, "keep")
      .mockImplementation(async () => {
        await gate;
        return err("IO_ERROR", "slow");
      });
    context.made.push("C:\\dev\\app\\sum.csv");
    await context.service.send(chatId, "one");
    context.started[0]?.say({ type: "result", is_error: false, result: "" });
    await expect.poll(() => keep.mock.calls.length).toBe(1);
    const next = context.service.send(chatId, "two");

    context.service.shutDown();
    open();

    expect((await next).ok).toBe(false);
    keep.mockRestore();
  });

  it("lets a reply finish, then renews the process before the next message (F22)", async () => {
    const context = await setup();
    const chatId = await context.create();
    await context.service.send(chatId, "one");

    await turnOff(context);
    expect(context.started[0]?.isKilled).toBe(false);
    context.started[0]?.say({ type: "result", is_error: false, result: "" });
    await context.service.send(chatId, "two");

    expect(context.started[0]?.isKilled).toBe(true);
    const renewed = context.started.find((t) =>
      t.written.join().includes("two"),
    );
    expect(renewed?.start.isMemoryOff).toBe(true);
  });

  it("never gives an incognito chat the memory (F31)", async () => {
    const context = await setup();

    await context.service.create(null, null, true);

    expect(context.started[0]?.start.isMemoryOff).toBe(true);
  });

  it("tells a new chat which language to reply in (F28)", async () => {
    const context = await setup();
    context.settings.preferences.replyLanguage = "Français";

    await context.create();

    expect(context.started[0]?.start.instructions).toBe(
      "Reply in this language: Français.",
    );
  });

  it("starts in the remembered mode and switches open chats (F5)", async () => {
    const context = await setup();
    context.settings.mode = "acceptEdits";
    await context.create();
    expect(context.started[0]?.start.mode).toBe("acceptEdits");

    expect((await context.service.setMode("manual")).ok).toBe(true);

    expect(context.started[0]?.written.at(-1)).toContain('"mode":"manual"');
    expect(await context.service.getMode()).toEqual({
      ok: true,
      value: "manual",
    });
  });

  it("changes nothing when the mode cannot be saved", async () => {
    const context = await setup();
    await context.create();
    context.settings.writeResult = err("IO_ERROR", "denied");

    expect((await context.service.setMode("manual")).ok).toBe(false);
    expect(context.started[0]?.written.join()).not.toContain("manual");
  });

  it("starts in the remembered model (F10)", async () => {
    const context = await setup();
    context.settings.model = "haiku";
    await context.create();
    expect(context.started[0]?.start.model).toBe("haiku");
  });

  it("changes the model of the shown chat and the waiting one only (F10)", async () => {
    const context = await setup();
    const older = await context.create();
    await context.service.send(older, "older");
    const shown = await context.create();
    await context.service.send(shown, "shown");
    await context.create();

    expect((await context.service.setModel("opus", shown)).ok).toBe(true);

    const told = context.started.filter(
      (each) => !each.isKilled && each.written.join().includes("set_model"),
    );
    // The shown chat and the two waiting; not the one left behind.
    expect(told).toHaveLength(3);
    expect(context.started[0]?.written.join()).not.toContain("set_model");
    expect(context.settings.model).toBe("opus");
  });

  it("starts in the remembered effort and changes it (F10)", async () => {
    const context = await setup();
    context.settings.effort = "low";
    const chatId = await context.create();
    expect(context.started[0]?.start.effort).toBe("low");

    expect((await context.service.setEffort("max", chatId)).ok).toBe(true);

    expect(context.started[0]?.written.at(-1)).toContain('"effortLevel":"max"');
  });

  describe("connector switches (F22)", () => {
    /** Each process answers what it is asked about connectors. */
    const answer = async (
      started: {
        written: string[];
        say: (message: unknown) => void;
      }[],
    ) => {
      for (const each of started) {
        for (const line of each.written) {
          const sent = z
            .object({
              request_id: z.string().optional(),
              request: z.object({ subtype: z.string() }).optional(),
            })
            .parse(JSON.parse(line));
          const response =
            sent.request?.subtype === "mcp_status"
              ? { mcpServers: [{ name: "files", status: "connected" }] }
              : sent.request?.subtype === "mcp_toggle"
                ? {}
                : undefined;
          if (response === undefined) continue;
          each.say({
            type: "control_response",
            response: {
              subtype: "success",
              request_id: sent.request_id,
              response,
            },
          });
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 0));
    };
    const toggles = (each: { written: string[] }) =>
      each.written.filter((line) => line.includes('"mcp_toggle"'));
    const switchOff = async (
      context: Awaited<ReturnType<typeof setup>>,
      chatId: string,
      name: string,
    ) => {
      const done = context.service.switchConnector(chatId, name, false);
      await answer(context.started.slice(0, 1));
      await answer(context.started.slice(0, 1));
      return done;
    };

    it("switches the chat's own and renews every other process", async () => {
      const context = await setup();
      const chatId = await context.create();
      const spare = context.started[1];

      expect(await switchOff(context, chatId, "files")).toMatchObject({
        ok: true,
      });
      expect(context.started[0]?.isKilled).toBe(false);
      expect(toggles(context.started[0] ?? { written: [] })).toHaveLength(1);
      expect(spare?.isKilled).toBe(true);
    });

    it("leaves an incognito chat's process, which could not come back", async () => {
      const context = await setup();
      const made = await context.service.create(null, null, true);
      const hidden = made.ok ? made.value.chatId : "";
      await context.service.send(hidden, "secret");
      context.started[0]?.say({ type: "result", is_error: false, result: "" });
      await context.service.settled();
      const chatId = await context.create();
      const at = context.started.findIndex(
        (each) => !each.isKilled && each.start.cwd === "C:\\dev\\app",
      );

      const done = context.service.switchConnector(chatId, "files", false);
      await answer(context.started.slice(at, at + 1));
      await answer(context.started.slice(at, at + 1));

      expect(await done).toMatchObject({ ok: true });
      expect(context.started[0]?.isKilled).toBe(false);
    });

    it("resumes a chat whose first reply had not said a word", async () => {
      const context = await setup();
      const first = await context.create();
      await context.service.send(first, "hi");
      context.started[0]?.say({ type: "system", subtype: "init" });
      context.started[0]?.say({ type: "result", is_error: false, result: "" });
      const second = await context.create();
      const at = context.started.findIndex(
        (each, index) => index > 0 && !each.isKilled,
      );

      const done = context.service.switchConnector(second, "files", false);
      await answer(context.started.slice(at, at + 1));
      await answer(context.started.slice(at, at + 1));
      await done;
      await context.service.send(first, "again");

      const again = context.started.find((each) =>
        each.written.join().includes("again"),
      );
      expect(again?.start.isResume).toBe(true);
    });

    it("refuses a name the process did not give (S16)", async () => {
      const context = await setup();
      const chatId = await context.create();

      expect(await switchOff(context, chatId, "other")).toMatchObject({
        ok: false,
        error: { code: "NOT_FOUND" },
      });
      expect(context.started.flatMap(toggles)).toEqual([]);
    });

    it("refuses an unknown chat", async () => {
      const context = await setup();

      expect(await context.service.connectors("nope")).toMatchObject({
        ok: false,
      });
      expect(
        await context.service.switchConnector("nope", "files", false),
      ).toMatchObject({ ok: false });
    });
  });

  it("lists the models the started process reports, and keeps them", async () => {
    const context = await setup(undefined, false);
    await context.store.setTrusted(context.folderId);
    await context.service.create(context.folderId);

    const listed = context.service.listModels();
    for (const response of [
      { models: [{ value: "opus", displayName: "Opus 9" }] },
      { applied: { model: "claude-a", effort: null } },
    ]) {
      context.started[0]?.say({
        type: "control_response",
        response: { subtype: "success", request_id: "x", response },
      });
    }

    const expected = { value: { models: [{ name: "Opus 9" }] } };
    expect(await listed).toMatchObject(expected);
    // Still said once the processes that could answer are gone.
    for (const each of context.started) {
      each.exit({ code: 0, signal: null });
    }
    expect(await context.service.listModels()).toMatchObject(expected);
  });

  it("reads only the file a pending request names (S24, S25)", async () => {
    const context = await setup();
    context.files.content = "old";
    const chatId = await context.create();
    await context.service.send(chatId, "hi");
    context.started[0]?.say({
      type: "control_request",
      request_id: "r1",
      request: {
        subtype: "can_use_tool",
        tool_name: "Write",
        input: { file_path: "C:\\dev\\a.txt", content: "new" },
        tool_use_id: "t1",
      },
    });

    expect(await context.service.currentFile(chatId, "r1")).toEqual({
      ok: true,
      value: { content: "old" },
    });
    expect((await context.service.currentFile(chatId, "r2")).ok).toBe(false);
    expect(context.files.paths).toEqual(["C:\\dev\\a.txt"]);
  });

  describe("history (F8, F9)", () => {
    const said = {
      type: "assistant",
      message: { id: "m1", content: [{ type: "text", text: "Done." }] },
    };
    const saved = async (context: Awaited<ReturnType<typeof setup>>) => {
      const list = await context.history.list();
      return list.ok ? list.value : [];
    };

    it("saves a chat from its first message on, titled by it", async () => {
      const context = await setup();
      const chatId = await context.create();
      expect(await saved(context)).toEqual([]);

      await context.service.send(
        chatId,
        `  Fix   the build\n${"x".repeat(80)}`,
      );

      expect((await saved(context))[0]).toMatchObject({ chatId });
      expect((await saved(context))[0]?.title).toBe(
        `Fix the build ${"x".repeat(36)}`,
      );
    });

    it("opens a stopped chat with its events and resumes it", async () => {
      const context = await setup();
      const chatId = await context.create();
      await context.service.send(chatId, "hi");
      context.started[0]?.say(said);
      await context.manager.release(chatId);

      const opened = await context.service.open(chatId);

      expect(opened).toMatchObject({
        value: { status: "idle", isReadOnly: false },
      });
      expect(
        opened.ok && opened.value.events.map((event) => event.kind),
      ).toContain("assistant_text");

      await context.service.send(chatId, "more");
      expect(context.started.at(-1)?.start).toMatchObject({ isResume: true });
    });

    it("starts resuming as soon as a chat is opened, to learn if it is lost", async () => {
      const context = await setup();
      const chatId = await context.create();
      await context.service.send(chatId, "hi");
      context.started[0]?.say(said);
      await context.manager.release(chatId);

      await context.service.settled();
      const before = context.started.length;

      await context.service.open(chatId);

      expect(context.started).toHaveLength(before + 1);
      expect(context.started.at(-1)?.start).toMatchObject({ isResume: true });
      expect(context.started.at(-1)?.written).not.toContain("user_message");
    });

    it("closes what was left open when the app stopped", async () => {
      const context = await setup();
      const chatId = await context.create();
      await context.service.send(chatId, "hi");
      await context.chatStore.append(chatId, {
        kind: "tool_call",
        toolUseId: "t1",
        toolName: "Bash",
        input: {},
      });
      await context.chatStore.append(chatId, {
        kind: "approval_request",
        requestId: "r1",
        toolUseId: "t1",
        toolName: "Bash",
        input: {},
        canAlwaysAllow: false,
      });
      await context.manager.release(chatId);

      const opened = await context.service.open(chatId);

      expect(opened.ok && opened.value.events).toEqual(
        expect.arrayContaining([
          { kind: "approval_answer", requestId: "r1", decision: "deny" },
          {
            kind: "tool_result",
            toolUseId: "t1",
            content: "Interrupted",
            isError: true,
            denied: false,
          },
        ]),
      );
    });

    it("resumes a chat stopped before any text, however its process ended", async () => {
      const context = await setup();
      const chatId = await context.create();
      await context.service.send(chatId, "hi");
      context.started[0]?.say({ type: "system", subtype: "init" });
      context.started[0]?.say({
        type: "result",
        subtype: "error",
        is_error: true,
      });
      // As the idle rule and the limit of three do, without asking the service.
      await context.manager.release(chatId);

      await context.service.send(chatId, "again");

      const again = context.started.find((each) =>
        each.written.join().includes("again"),
      );
      expect(again?.start.isResume).toBe(true);
    });

    const stopBeforeText = async (
      context: Awaited<ReturnType<typeof setup>>,
      chatId: string,
    ) => {
      await context.service.send(chatId, "hi");
      context.started[0]?.say({ type: "system", subtype: "init" });
      context.started[0]?.say({
        type: "result",
        subtype: "error",
        is_error: true,
      });
      await context.service.settled();
      await context.manager.release(chatId);
    };

    it("resumes such a chat after the app was restarted", async () => {
      const context = await setup();
      const chatId = await context.create();
      await stopBeforeText(context, chatId);
      const restarted = context.restart();

      await restarted.open(chatId);
      await restarted.send(chatId, "again");

      const again = context.started.find((each) =>
        each.written.join().includes("again"),
      );
      expect(again?.start.isResume).toBe(true);
    });

    it("keeps a stricter mode reported with the session's first line (F5)", async () => {
      const context = await setup();
      const chatId = await context.create();
      await context.service.send(chatId, "hi");
      context.started[0]?.say({
        type: "system",
        subtype: "init",
        permissionMode: "plan",
      });
      context.started[0]?.say({
        type: "system",
        subtype: "status",
        permissionMode: "plan",
      });
      await context.manager.release(chatId);

      await context.service.send(chatId, "again");

      const again = context.started.find((each) =>
        each.written.join().includes("again"),
      );
      expect(again?.start.mode).toBe("plan");
    });

    it("never resumes an incognito chat stopped before any text (F31)", async () => {
      const context = await setup();
      const made = await context.service.create(null, null, true);
      const chatId = made.ok ? made.value.chatId : "";
      await stopBeforeText(context, chatId);

      await context.service.send(chatId, "again");

      const again = context.started.find((each) =>
        each.written.join().includes("again"),
      );
      expect(again?.start.isResume).toBe(false);
    });

    it("opens read-only once Claude Code lost the session", async () => {
      const context = await setup();
      const chatId = await context.create();
      await context.service.send(chatId, "hi");
      await context.chatStore.update(chatId, { sessionLost: true });
      await context.manager.release(chatId);

      expect(await context.service.open(chatId)).toMatchObject({
        value: { isReadOnly: true },
      });
      expect((await context.service.send(chatId, "again")).ok).toBe(false);
    });

    it.each([
      ["auto", "manual", "manual"],
      ["manual", "auto", "manual"],
      ["plan", "acceptEdits", "plan"],
    ] as const)(
      "reopens a chat saved in %s with %s chosen since as %s",
      async (savedMode, chosen, expected) => {
        const context = await setup();
        context.settings.mode = savedMode;
        const chatId = await context.create();
        await context.service.send(chatId, "hi");
        await context.manager.release(chatId);
        const restarted = context.restart();
        context.settings.mode = chosen;

        expect(await restarted.open(chatId)).toMatchObject({
          value: { mode: expected },
        });
        await restarted.send(chatId, "more");
        expect(context.started.at(-1)?.start.mode).toBe(expected);
      },
    );

    it("removes a chat only after its attachments are copied (S40)", async () => {
      const context = await setup();
      const chatId = await context.create();
      const added = await context.attachments.add({
        name: "a.txt",
        bytes: new Uint8Array([1]),
      });
      if (!added.ok) throw new Error("not added");
      const place = context.attachments.place.bind(context.attachments);
      let finish = () => {};
      const held = new Promise<void>((resolve) => {
        finish = resolve;
      });
      context.attachments.place = async (id, chosen) => {
        await held;
        return place(id, chosen);
      };
      const sent = context.service.send(chatId, "hi", [
        added.value.attachmentId,
      ]);
      let isDeleted = false;

      const deleting = context.service
        .delete(chatId)
        .then(() => (isDeleted = true));
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(isDeleted).toBe(false);
      finish();
      await deleting;

      expect((await sent).ok).toBe(false);
    });

    it("starts nothing for a chat that is being deleted", async () => {
      const context = await setup();
      const chatId = await context.create();
      await context.service.send(chatId, "hi");

      const deleting = context.service.delete(chatId);
      const sent = context.service.send(chatId, "again");
      const opened = context.service.open(chatId);
      await deleting;
      await context.service.settled();

      expect((await sent).ok).toBe(false);
      expect((await opened).ok).toBe(false);
      const session = context.started[0]?.start.sessionId;
      expect(
        context.started.filter((t) => t.start.sessionId === session),
      ).toHaveLength(1);
    });

    it("denies an open request when its chat is deleted (S23)", async () => {
      const context = await setup();
      const chatId = await context.create();
      await context.service.send(chatId, "hi");
      context.started[0]?.say({
        type: "control_request",
        request_id: "r1",
        request: {
          subtype: "can_use_tool",
          tool_name: "Bash",
          input: { command: "ls" },
          tool_use_id: "t1",
        },
      });

      await context.service.delete(chatId);

      expect(context.started[0]?.written.at(-1)).toContain('"behavior":"deny"');
    });

    it("deletes a running chat and its process", async () => {
      const context = await setup();
      const chatId = await context.create();
      await context.service.send(chatId, "hi");

      expect((await context.service.delete(chatId)).ok).toBe(true);

      expect(context.started[0]?.isKilled).toBe(true);
      expect(await saved(context)).toEqual([]);
      expect(context.sink.events.map(({ event }) => event.kind)).not.toContain(
        "notice",
      );
    });
  });

  it("sends what was attached and lets Claude read the folder (F7)", async () => {
    const context = await setup();
    const chatId = await context.create();
    const added = await context.attachments.add({
      name: "notes.txt",
      bytes: new Uint8Array([104, 105]),
    });
    const id = added.ok ? added.value.attachmentId : "";

    expect((await context.service.send(chatId, "", [id])).ok).toBe(true);

    expect(context.started[0]?.start.addDir).toContain(chatId);
    expect(context.started[0]?.written.at(-1)).toContain("Attached files:");
    expect(await context.history.list()).toMatchObject({
      value: [{ title: "notes.txt" }],
    });
  });

  it("sends with the mode chosen while the files were copied", async () => {
    const context = await setup();
    const chatId = await context.create();
    const added = await context.attachments.add({
      name: "a.txt",
      bytes: new Uint8Array(1),
    });
    const id = added.ok ? added.value.attachmentId : "";

    const sending = context.service.send(chatId, "hi", [id]);
    void context.manager.release(chatId);
    await context.service.setMode("manual");
    await sending;

    expect(context.started.at(-1)?.start.mode).toBe("manual");
  });

  it("leaves no folder for the chat that was started ahead", async () => {
    const context = await setup();
    const chatId = await context.create();
    const folder = context.started[0];
    context.manager.find(chatId)?.warm();
    const addDir = (folder ?? context.started[0])?.start.addDir ?? "";

    await context.service.close();

    expect(addDir).not.toBe("");
    expect(existsSync(addDir)).toBe(false);
  });

  it("passes on a missing claude.exe", async () => {
    const context = await setup();
    context.locator.result = err("CLAUDE_NOT_FOUND", "gone");
    await context.store.setTrusted(context.folderId);

    expect(await context.service.create(context.folderId)).toBe(
      context.locator.result,
    );
  });

  it("asks for a claude.exe outside the chat's folder (S19)", async () => {
    const context = await setup("C:\\dev\\app");

    await context.create();

    expect(new Set(context.locator.asked)).toEqual(new Set(["C:\\dev\\app"]));
  });

  it("takes a mode changed while the project is being read (F5)", async () => {
    const { service, projects, started, store } = await setup();
    const added = await store.upsert("C:\\dev\\app", "app");
    const folderId = added.ok ? added.value.folderId : "";
    await store.setTrusted(folderId);
    const real = projects.get.bind(projects);
    vi.spyOn(projects, "get").mockImplementation(async (id) => {
      await service.setMode("plan");
      return real(id);
    });

    await service.create(folderId, "77777777-7777-4777-8777-777777777777");

    expect(started[0]?.start.mode).toBe("plan");
  });

  it("runs the chat in its folder and forwards events", async () => {
    const { service, create, started, sink, executables } = await setup();
    const chatId = await create();

    expect((await service.send(chatId, "hi")).ok).toBe(true);

    expect(new Set(executables)).toEqual(new Set(["C:\\tools\\claude.exe"]));
    expect(started[0]?.start).toMatchObject({
      cwd: "C:\\dev\\app",
      mode: "auto",
      model: "default",
      isResume: false,
    });
    expect(sink.events[0]).toMatchObject({
      chatId,
      event: {
        kind: "user_message",
        text: "hi",
      },
    });
  });

  describe("what Undo needs (F49)", () => {
    const writes = (path: string) => ({
      type: "assistant",
      message: {
        id: "m1",
        content: [
          {
            type: "tool_use",
            id: "w1",
            name: "Write",
            input: { file_path: path },
          },
        ],
      },
    });
    const PATH = "C:\\dev\\app\\a.ts";

    async function wrote(isIncognito = false, isDenied = false) {
      const chat = await setup();
      const { service, started, store, folderId, files } = chat;
      files.digests.set(PATH, "A1");
      await store.setTrusted(folderId);
      const made = await service.create(folderId, null, isIncognito);
      if (!made.ok) throw new Error(made.error.message);
      const { chatId } = made.value;
      await service.settled();
      await service.send(chatId, "go");
      const own = started.find((each) => each.written.join().includes('"go"'));
      own?.say({ type: "system", subtype: "init" });
      own?.say(writes(PATH));
      own?.say({
        type: "user",
        message: {
          content: [
            {
              type: "tool_result",
              tool_use_id: "w1",
              content: "ok",
              is_error: isDenied,
            },
          ],
        },
      });
      own?.say({ type: "result", is_error: false, result: "" });
      await service.settled();
      return { ...chat, chatId, own };
    }

    it("records how the written files were left, under the message's checkpoint", async () => {
      const { history, chatId } = await wrote();

      await vi.waitFor(async () => {
        const loaded = await history.load(chatId);
        const events = loaded.ok ? loaded.value.events : [];
        const said = events.find((event) => event.kind === "user_message");
        expect(events).toContainEqual({
          kind: "files_left",
          checkpoint: said?.checkpoint,
          files: [{ path: PATH, sha256: "A1" }],
        });
        expect(said?.checkpoint).toBeDefined();
      });
    });

    it("records nothing for a write that was denied or failed", async () => {
      const { history, chatId } = await wrote(false, true);
      await new Promise((resolve) => {
        setImmediate(resolve);
      });

      const loaded = await history.load(chatId);

      expect(
        loaded.ok && loaded.value.events.some((e) => e.kind === "files_left"),
      ).toBe(false);
    });

    it("starts Undo's process in the mode chosen meanwhile, not the older one", async () => {
      const { service, manager, started, chatId } = await wrote();
      await service.setMode("auto");
      await manager.release(chatId);
      const before = started.length;

      await service.whileIdle(chatId, async (idle) => {
        // Chosen after the chat was looked up, with no process to tell.
        await service.setMode("manual");
        void idle.rewind("u", true);
        return ok(undefined);
      });

      expect(started.slice(before).at(-1)?.start.mode).toBe("manual");
    });

    it("gives an incognito chat no checkpoint", async () => {
      const { own, sink, service, chatId } = await wrote(true);

      expect(own?.written.join()).not.toContain('"uuid"');
      expect(sink.events.some(({ event }) => event.kind === "files_left")).toBe(
        false,
      );
      expect(
        await service.whileIdle(chatId, () => Promise.resolve(ok(undefined))),
      ).toMatchObject({ error: { code: "NOT_FOUND" } });
    });

    it("holds the chat idle, so nothing is sent while files are put back", async () => {
      const { service, chatId } = await wrote();
      // Made first, so that releasing does not depend on when the work begins.
      let release = () => {};
      const gate = new Promise<Result<void>>((resolve) => {
        release = () => {
          resolve(ok(undefined));
        };
      });
      const working = service.whileIdle(chatId, () => gate);
      await new Promise((resolve) => {
        setImmediate(resolve);
      });

      expect(service.isBusy(chatId)).toBe(true);
      expect(await service.send(chatId, "next")).toMatchObject({
        error: { code: "SESSION_BUSY" },
      });
      release();
      expect(await working).toEqual(ok(undefined));
    });
  });

  it("says where an opened chat works (F48)", async () => {
    const { service, create } = await setup();
    const chatId = await create();
    await service.send(chatId, "hi");
    await service.settled();

    expect(await service.open(chatId)).toMatchObject({
      value: { folderPath: "C:\\dev\\app" },
    });
  });

  it.each([false, true])(
    "knows the file of a step, incognito %s (F46)",
    async (isIncognito) => {
      const { service, started, store, folderId } = await setup();
      await store.setTrusted(folderId);
      const made = await service.create(folderId, null, isIncognito);
      if (!made.ok) throw new Error(made.error.message);
      const { chatId } = made.value;
      await service.settled();
      await service.send(chatId, "go");
      // Not the last one started: that may be the spare, waiting for the next chat.
      started
        .find((each) => each.written.join().includes('"go"'))
        ?.say({
          type: "assistant",
          message: {
            id: "m1",
            content: [
              {
                type: "tool_use",
                id: "t1",
                name: "Edit",
                input: { file_path: "C:\\dev\\app\\a.ts" },
              },
            ],
          },
        });
      await new Promise((resolve) => {
        setImmediate(resolve);
      });

      expect(await service.stepFile(chatId, "t1")).toMatchObject({
        value: { path: "C:\\dev\\app\\a.ts" },
      });
      expect((await service.stepFile(chatId, "other")).ok).toBe(false);
    },
  );

  it("reuses the session and forwards each event once", async () => {
    const { service, create, started, sink } = await setup();
    const chatId = await create();
    await service.send(chatId, "one");
    started[0]?.say({ type: "result", is_error: false, result: "" });

    await service.send(chatId, "two");
    await service.settled();

    // Its own, the spare, and the one that took its place.
    expect(started).toHaveLength(3);
    expect(started[0]?.written.join()).toContain("two");
    expect(
      sink.events.filter(({ event }) => event.kind === "user_message"),
    ).toHaveLength(2);
  });

  it("stops a running turn, and ignores stop before the first message", async () => {
    const { service, create, started } = await setup();
    const chatId = await create();
    expect(service.stop(chatId).ok).toBe(true);
    await service.send(chatId, "hi");

    started[0]?.say({ type: "system", subtype: "init" });
    service.stop(chatId);

    expect(started[0]?.written.at(-1)).toContain("interrupt");
  });

  it("disposes every session (S22)", async () => {
    const { service, create, started, manager } = await setup();
    await service.send(await create(), "a");
    await service.send(await create(), "b");

    await manager.disposeAll();

    expect(started.length).toBeGreaterThanOrEqual(2);
    expect(started.filter((transport) => !transport.isKilled)).toEqual([]);
  });
});

describe("message times (F18)", () => {
  it("stamps what was said, and nothing else", () => {
    const history = new ChatHistory(
      new FileChatStore(mkdtempSync(join(tmpdir(), "stamp-"))),
      new FakeClock(),
      new FakeEventSink(),
    );
    const at = new FakeClock().now().toISOString();

    expect(history.stamp({ kind: "user_message", text: "hi" })).toEqual({
      kind: "user_message",
      text: "hi",
      at,
    });
    expect(history.stamp({ kind: "status", status: "idle" })).toEqual({
      kind: "status",
      status: "idle",
    });
  });
});

describe("a scheduled run (F21)", () => {
  it("has its own chat and leaves the one started ahead", async () => {
    const workspace = new FakeWorkspace();
    const { factory, started } = fakeTransports();
    const sink = new FakeEventSink();
    const history = new ChatHistory(
      new FileChatStore(mkdtempSync(join(tmpdir(), "history-"))),
      new FakeClock(),
      sink,
    );
    const service = new ChatService({
      madeSince: () => Promise.resolve([]),
      clock: new FakeClock(),
      setup: new FakeSetupStamp(),
      sessions: new FakeTerminalSessions(),
      attachments: new FileAttachments(
        mkdtempSync(join(tmpdir(), "attached-")),
        () => "data:thumb",
        { now: () => new Date() },
      ),
      folders: new FakeFolderStore(),
      projects: new FileProjectStore(
        join(mkdtempSync(join(tmpdir(), "projects-")), "projects.json"),
        new FakeClock(),
      ),
      workspace,
      settings: new FakeSettingsStore(),
      files: new FakeTextFiles(),
      locator: new FakeLocator(),
      manager: new DefaultSessionManager(
        () => factory,
        new FakeLogger(),
        new FakeTimers(),
      ),
      sink,
      history,
    });
    const ahead = await service.create(null);

    const run = await service.run(null, "Summarise", "Brief");

    expect(run.ok && ahead.ok && run.value.chatId).not.toBe(
      ahead.ok && ahead.value.chatId,
    );
    const ran = started.find((t) => t.written.join().includes("Summarise"));
    expect(ran).toBeDefined();
    expect(started[0]?.isKilled).toBe(false);
    expect(service.isBusy(run.ok ? run.value.chatId : "")).toBe(true);
    expect(await history.list()).toMatchObject({
      ok: true,
      value: [{ title: "Brief" }],
    });
  });
});
