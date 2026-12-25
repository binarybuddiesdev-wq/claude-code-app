import { describe, expect, it, vi } from "vitest";
import { existsSync, mkdtempSync } from "node:fs";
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
import { err } from "../../../../src/shared/errors";
import {
  FakeDialogs,
  FakeEventSink,
  FakeFolderStore,
  FakeLocator,
  FakeWorkspace,
  FakeTimers,
  FakeClock,
  FakeTextFiles,
  FakeSettingsStore,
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

describe("ChatService with the real session manager", () => {
  async function setup(path = "C:\\dev\\app") {
    const store = new FakeFolderStore();
    const locator = new FakeLocator();
    const sink = new FakeEventSink();
    const { factory, started } = fakeTransports();
    const executables: string[] = [];
    const manager = new DefaultSessionManager(
      (executable) => {
        executables.push(executable);
        return factory;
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
    const restart = () =>
      new ChatService({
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
      return chat.value.chatId;
    };
    return {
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

  it("keeps nothing of an incognito chat (F31)", async () => {
    const { service, started, chatStore, attachments } = await setup();
    const discard = vi.spyOn(attachments, "discard");
    const made = await service.create(null, null, true);
    const chatId = made.ok ? made.value.chatId : "";

    await service.send(chatId, "secret");

    expect(started.at(-1)?.start.isIncognito).toBe(true);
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

    expect(discard).toHaveBeenCalledTimes(2);
  });

  it("refuses an untrusted folder and starts no process (S29)", async () => {
    const { service, folderId, started } = await setup();

    expect(await service.create(folderId)).toMatchObject({
      error: { code: "FOLDER_NOT_TRUSTED" },
    });
    expect(started).toHaveLength(0);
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

    expect(context.locator.asked).toEqual(["C:\\workspace"]);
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

    expect(context.started).toHaveLength(1);
    expect(context.started[0]?.written).toEqual([]);
  });

  it("keeps only one process that has had no message", async () => {
    const context = await setup();

    const first = await context.create();
    await context.create();

    expect(context.started.map((t) => t.isKilled)).toEqual([true, false]);
    // Its chat stays: another window may be about to send to it (F29).
    expect(await context.service.send(first, "hi")).toMatchObject({ ok: true });
  });

  describe("the waiting chat (02 §3)", () => {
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

      expect(await again(service, held)).toBe(true);
      expect(started.map((t) => t.isKilled)).toEqual([false]);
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
      started.at(-1)?.exit({ code: 0, signal: null });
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

    it("ends when a plugin changes", async () => {
      const { service, started } = await setup();
      const first = await service.create(null);
      const held = first.ok ? first.value.chatId : "";

      await service.dropWaiting();

      expect(started.map((t) => t.isKilled)).toEqual([true]);
      expect(await again(service, held)).toBe(false);
    });
  });

  it("never stops a chat that has had a message", async () => {
    const context = await setup();
    const used = await context.create();
    await context.service.send(used, "hi");

    await context.create();

    expect(context.started.map((t) => t.isKilled)).toEqual([false, false]);
  });

  it("warms only the newest choice when creates overlap", async () => {
    const context = await setup();

    const [older, newer] = await Promise.all([
      context.service.create(null),
      context.service.create(null),
    ]);

    expect(context.started).toHaveLength(1);
    expect(older.ok && newer.ok).toBe(true);
    if (!newer.ok) return;
    await context.service.send(newer.value.chatId, "hi");
    expect(context.started).toHaveLength(1);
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

    expect(context.started.map((t) => t.start.isMemoryOff)).toEqual([
      false,
      true,
    ]);
    expect(context.started[0]?.isKilled).toBe(true);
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
    expect(context.started[1]?.start.isMemoryOff).toBe(true);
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
    expect(context.started[0]?.written).toEqual([]);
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
    await context.service.send(older, "hi");
    const shown = await context.create();
    await context.service.send(shown, "hi");
    await context.create();

    expect((await context.service.setModel("opus", shown)).ok).toBe(true);

    expect(
      context.started.map((each) =>
        each.written.some((line) => line.includes("set_model")),
      ),
    ).toEqual([false, true, true]);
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

  it("lists the models the started process reports, and keeps them", async () => {
    const context = await setup();
    await context.create();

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
    await context.service.send(await context.create(), "hi");
    expect(await context.service.listModels()).toBeDefined();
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

      await context.service.open(chatId);

      expect(context.started).toHaveLength(2);
      expect(context.started[1]?.start).toMatchObject({ isResume: true });
      expect(context.started[1]?.written).not.toContain("user_message");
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

      expect((await sent).ok).toBe(false);
      expect((await opened).ok).toBe(false);
      expect(context.started).toHaveLength(1);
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

    expect(context.locator.asked).toEqual(["C:\\dev\\app"]);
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

    expect(executables).toEqual(["C:\\tools\\claude.exe"]);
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

  it("reuses the session and forwards each event once", async () => {
    const { service, create, started, sink } = await setup();
    const chatId = await create();
    await service.send(chatId, "one");
    started[0]?.say({ type: "result", is_error: false, result: "" });

    await service.send(chatId, "two");

    expect(started).toHaveLength(1);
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

    expect(started.map((transport) => transport.isKilled)).toEqual([
      true,
      true,
    ]);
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
    expect(started[0]?.isKilled).toBe(false);
    expect(started[1]?.written.join()).toContain("Summarise");
    expect(service.isBusy(run.ok ? run.value.chatId : "")).toBe(true);
    expect(await history.list()).toMatchObject({
      ok: true,
      value: [{ title: "Brief" }],
    });
  });
});
