import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { Session } from "../../../../src/main/claude/session";
import type { SessionStart } from "../../../../src/main/ports";
import type { ChatEvent } from "../../../../src/shared/chat";
import { FakeLogger } from "../../../fakes/fake-logger";
import { fakeTransports } from "../../../fakes/fake-transport";

const start: SessionStart = {
  cwd: "C:\\work",
  sessionId: "0f8fad5b-d9cb-469f-a165-70867728950e",
  isResume: false,
  mode: "manual",
  model: "default",
  effort: "default",
  addDir: undefined,
};
const hello = { text: "hello", images: [] };

const INIT = { type: "system", subtype: "init" };
const RESULT = { type: "result", is_error: false, result: "ok" };
const ASK = {
  type: "control_request",
  request_id: "r1",
  request: {
    subtype: "can_use_tool",
    tool_name: "Write",
    input: { file_path: "a.txt" },
    tool_use_id: "t1",
  },
};

function setup() {
  const { factory, started } = fakeTransports();
  const logger = new FakeLogger();
  const session = new Session(factory, start, logger);
  const events: ChatEvent[] = [];
  session.onEvent((event) => events.push(event));
  const cli = () => {
    const transport = started.at(-1);
    if (transport === undefined) throw new Error("no process started");
    return transport;
  };
  const kinds = () =>
    events.map((event) =>
      event.kind === "status" ? `status:${event.status}` : event.kind,
    );
  return { session, events, started, cli, kinds, logger };
}

/** A session with a turn running. */
function running() {
  const context = setup();
  context.session.send(hello);
  context.cli().say(INIT);
  return context;
}

/** A session with one approval card open. */
function asking() {
  const context = running();
  context.cli().say(ASK);
  return context;
}

describe("Session states", () => {
  it("starts idle with no process", () => {
    const { session, started } = setup();

    expect(session.state).toBe("idle");
    expect(started).toHaveLength(0);
  });

  it("idle -> starting on send, which starts a process and writes the message", () => {
    const { session, cli, kinds } = setup();

    expect(session.send(hello).ok).toBe(true);

    expect(session.state).toBe("starting");
    expect(kinds()).toEqual(["user_message", "status:starting"]);
    expect(
      cli().written.filter((line) => line.includes('"type":"user"')),
    ).toHaveLength(1);
    expect(cli().start).toEqual(start);
  });

  it("starting -> running on init", () => {
    expect(running().session.state).toBe("running");
  });

  it("running -> idle on result", () => {
    const { session, cli, events } = running();

    cli().say(RESULT);

    expect(session.state).toBe("idle");
    expect(events.slice(-2)).toEqual([
      { kind: "turn_end", outcome: "done" },
      { kind: "status", status: "idle" },
    ]);
  });

  it("reuses the process for the next message", () => {
    const { session, cli, started } = running();
    cli().say(RESULT);

    session.send(hello);

    expect(started).toHaveLength(1);
    expect(session.state).toBe("starting");
  });

  it.each([
    [
      "starting",
      () => {
        const context = setup();
        context.session.send(hello);
        return context;
      },
    ],
    ["running", running],
    ["waiting_approval", asking],
  ])("refuses send while %s with SESSION_BUSY", (state, arrange) => {
    const { session } = arrange();

    expect(session.state).toBe(state);
    expect(session.send(hello)).toMatchObject({
      ok: false,
      error: { code: "SESSION_BUSY" },
    });
  });

  it("any -> stopped on process exit, and the next send resumes", () => {
    const { session, cli, events, started } = running();

    cli().exit({ code: 1, signal: null });

    expect(session.state).toBe("stopped");
    expect(events.at(-2)).toEqual({
      kind: "turn_end",
      outcome: "error",
      error: "Claude Code exited (code 1)",
    });
    session.send(hello);
    expect(started).toHaveLength(2);
    expect(cli().start.isResume).toBe(true);
  });

  it("starts afresh, not with resume, when the first start never reached init", () => {
    const { session, cli } = setup();
    session.send(hello);
    cli().complain("crash detail");
    cli().exit({ code: 1, signal: null });

    session.send(hello);

    expect(cli().start.isResume).toBe(false);
  });

  it("adds stderr to the error when the process dies before init", () => {
    const { session, cli, events } = setup();
    session.send(hello);
    cli().complain("crash detail\n");

    cli().exit({ code: 1, signal: null });

    expect(events.at(-2)).toMatchObject({
      error: "Claude Code exited (code 1): crash detail",
    });
  });

  it("ends an idle session quietly when its process exits", () => {
    const { session, cli, kinds } = running();
    cli().say(RESULT);
    const before = kinds().length;

    cli().exit({ code: 0, signal: null });

    expect(session.state).toBe("stopped");
    expect(kinds()).toHaveLength(before);
  });
});

describe("Session events", () => {
  it("streams deltas under the current message id and reports status changes once", () => {
    const { cli, events, kinds } = running();
    const stream = (event: unknown) => {
      cli().say({ type: "stream_event", event });
    };
    const delta = (text: string) => {
      stream({
        type: "content_block_delta",
        delta: { type: "text_delta", text },
      });
    };

    cli().say({ type: "system", subtype: "thinking_tokens" });
    stream({ type: "message_start", message: { id: "m1" } });
    delta("a");
    delta("b");

    expect(kinds().slice(2)).toEqual([
      "status:thinking",
      "status:responding",
      "assistant_text_delta",
      "assistant_text_delta",
    ]);
    expect(events.at(-1)).toEqual({
      kind: "assistant_text_delta",
      messageId: "m1",
      text: "b",
    });
  });

  it("says which try it is on when Claude cannot be reached, until it answers (F3)", () => {
    const { session, cli, events } = setup();
    session.send(hello);
    cli().say(INIT);
    const fail = (attempt: number) => {
      cli().say({
        type: "system",
        subtype: "api_retry",
        attempt,
        max_retries: 10,
        retry_delay_ms: 583,
        error_status: null,
        error: "unknown",
      });
    };
    fail(1);
    fail(2);
    cli().say({ type: "system", subtype: "thinking_tokens" });

    const tries = events.flatMap((event) =>
      event.kind === "status" ? [[event.status, event.retry?.attempt]] : [],
    );
    expect(tries).toEqual([
      ["starting", undefined],
      ["starting", 1],
      ["starting", 2],
      ["thinking", undefined],
    ]);
  });

  it("says how far the start-up scripts are, also those before the message (F3)", () => {
    const { session, cli, events } = setup();
    const script = (subtype: string, event = "SessionStart") => {
      cli().say({ type: "system", subtype, hook_event: event });
    };
    session.warm();
    script("hook_started");
    script("hook_started");
    script("hook_response");
    expect(events).toEqual([]);

    session.send(hello);
    script("hook_response");
    cli().say(INIT);
    script("hook_started");
    script("hook_started", "Stop");

    const counts = events.flatMap((event) =>
      event.kind === "status" && event.scripts !== undefined
        ? [event.scripts]
        : [],
    );
    expect(counts).toEqual([
      { done: 1, total: 2 },
      { done: 2, total: 2 },
    ]);
  });

  it("is finishing once the answer is complete, not between steps", () => {
    const { cli, kinds } = running();
    const stops = (reason: string | null) => {
      cli().say({
        type: "stream_event",
        event: { type: "message_delta", delta: { stop_reason: reason } },
      });
    };
    stops("tool_use");
    expect(kinds()).not.toContain("status:finishing");
    stops("end_turn");
    expect(kinds().at(-1)).toBe("status:finishing");
    cli().say(RESULT);
    expect(kinds().at(-1)).toBe("status:idle");
  });

  it("logs only the label of a line it ignores", () => {
    const { cli, logger } = running();

    cli().say('{"type":"brand_new","secret":"chat text"}');

    expect(logger.entries).toContainEqual({
      level: "debug",
      event: "claude.line_ignored",
      fields: { label: "brand_new" },
    });
    expect(JSON.stringify(logger.entries)).not.toContain("chat text");
  });

  it("ends a failed turn with the CLI's text", () => {
    const { cli, events } = running();

    cli().say({ type: "result", is_error: true, result: "usage limit" });

    expect(events.at(-2)).toEqual({
      kind: "turn_end",
      outcome: "error",
      error: "usage limit",
    });
  });

  it("shows a refused control request as a notice", () => {
    const { cli, events } = running();

    cli().say({
      type: "control_response",
      response: { subtype: "error", error: "bad model" },
    });

    expect(events.at(-1)).toEqual({ kind: "notice", text: "bad model" });
  });

  it("refuses a request it does not support", () => {
    const { cli } = running();

    cli().say({
      type: "control_request",
      request_id: "r9",
      request: { subtype: "new_thing" },
    });

    expect(cli().messages.at(-1)).toMatchObject({
      response: { subtype: "error", request_id: "r9" },
    });
  });

  it("reports a missing executable as CLAUDE_NOT_FOUND", () => {
    const { session, cli, events } = setup();
    session.send(hello);

    cli().exit({ code: null, signal: null });

    expect(events).toContainEqual({
      kind: "notice",
      text: "Claude Code could not be started",
      code: "CLAUDE_NOT_FOUND",
    });
  });

  it("reports a lost session named only on stderr", () => {
    const { session, cli, events } = setup();
    session.send(hello);
    cli().complain("No conversation found with session ID: x\n");

    cli().exit({ code: 1, signal: null });

    expect(events).toContainEqual(
      expect.objectContaining({ kind: "notice", code: "SESSION_LOST" }),
    );
  });
});

describe("Session approvals", () => {
  it("running -> waiting_approval on a permission request", () => {
    const { session, events } = asking();

    expect(session.state).toBe("waiting_approval");
    expect(events.slice(-2)).toEqual([
      { kind: "status", status: "waiting_approval" },
      {
        kind: "approval_request",
        requestId: "r1",
        toolUseId: "t1",
        toolName: "Write",
        input: { file_path: "a.txt" },
        canAlwaysAllow: false,
      },
    ]);
  });

  it("writes nothing to the CLI until an answer arrives (S23)", () => {
    const { cli } = asking();
    expect(
      cli().written.filter((line) => line.includes('"type":"user"')),
    ).toHaveLength(1);
    // Nothing but the two start-up requests besides.
    expect(cli().written).toHaveLength(3);
  });

  it("waiting_approval -> running on allow", () => {
    const { session, cli, events } = asking();

    expect(session.answerApproval("r1", { behavior: "allow" }).ok).toBe(true);

    expect(session.state).toBe("running");
    expect(cli().messages.at(-1)).toMatchObject({
      response: {
        request_id: "r1",
        response: {
          behavior: "allow",
          updatedInput: { file_path: "a.txt" },
        },
      },
    });
    expect(events).toContainEqual({
      kind: "approval_answer",
      requestId: "r1",
      decision: "allow",
    });
  });

  it("marks the tool result of a denied call", () => {
    const { session, cli, events } = asking();
    session.answerApproval("r1", { behavior: "deny", reason: "not now" });

    cli().say({
      type: "user",
      message: {
        content: [
          {
            type: "tool_result",
            tool_use_id: "t1",
            is_error: true,
            content: "not now",
          },
        ],
      },
    });

    expect(events.at(-1)).toMatchObject({ kind: "tool_result", denied: true });
    expect(events).toContainEqual({
      kind: "approval_answer",
      requestId: "r1",
      decision: "deny",
      reason: "not now",
    });
  });

  it("stays waiting until every request is answered", () => {
    const { session, cli } = asking();
    cli().say({ ...ASK, request_id: "r2" });

    session.answerApproval("r1", { behavior: "deny" });

    expect(session.state).toBe("waiting_approval");
  });

  it("accepts an answer only once and only for a pending id (S24)", () => {
    const { session, cli } = asking();
    const unknown = session.answerApproval("nope", { behavior: "allow" });
    session.answerApproval("r1", { behavior: "deny" });
    const written = cli().written.length;

    const again = session.answerApproval("r1", { behavior: "allow" });

    expect(unknown).toMatchObject({ error: { code: "NOT_FOUND" } });
    expect(again).toMatchObject({ error: { code: "NOT_FOUND" } });
    expect(cli().written).toHaveLength(written);
  });

  it("denies the open request when the process dies", () => {
    const { cli, events } = asking();

    cli().exit({ code: 1, signal: null });

    expect(events).toContainEqual({
      kind: "approval_answer",
      requestId: "r1",
      decision: "deny",
    });
  });

  it("denies the open request on dispose and kills the process (S23)", async () => {
    const { session, cli, events } = asking();

    await session.dispose();

    expect(cli().messages.at(-1)).toMatchObject({
      response: { response: { behavior: "deny" } },
    });
    expect(cli().isKilled).toBe(true);
    expect(session.state).toBe("stopped");
    expect(events).toContainEqual({ kind: "turn_end", outcome: "stopped" });
  });

  it("disposes a session that never started", async () => {
    const { session, events } = setup();

    await session.dispose();

    expect(session.state).toBe("stopped");
    expect(events.filter((event) => event.kind === "turn_end")).toEqual([]);
  });
});

describe("Session ordering", () => {
  it("stays consistent when a request is answered as soon as it is emitted", () => {
    const { session, cli, kinds } = running();
    session.onEvent((event) => {
      if (event.kind === "approval_request") {
        session.answerApproval(event.requestId, { behavior: "allow" });
      }
    });

    cli().say(ASK);

    expect(session.state).toBe("running");
    expect(kinds().at(-1)).toBe("status:responding");
  });

  it("is no longer busy when turn_end is emitted", () => {
    const { session, cli } = running();
    const states: string[] = [];
    session.onEvent((event) => {
      if (event.kind === "turn_end") states.push(session.state);
    });

    cli().say(RESULT);

    expect(states).toEqual(["idle"]);
  });

  it("leaves waiting_approval when stop denies the request", () => {
    const { session } = asking();

    session.stop();

    expect(session.state).toBe("running");
  });
});

describe("Session controls", () => {
  it("interrupts, denies open requests and marks the turn stopped", () => {
    const { session, cli, events } = asking();

    session.stop();
    cli().say({ type: "result", is_error: true, errors: ["aborted"] });

    expect(cli().messages.slice(-2)).toMatchObject([
      { response: { response: { behavior: "deny" } } },
      { request: { subtype: "interrupt" } },
    ]);
    expect(events.at(-2)).toEqual({ kind: "turn_end", outcome: "stopped" });
  });

  it("reports stopped when the process exits after a stop", () => {
    const { session, cli, events } = running();
    session.stop();

    cli().exit({ code: 1, signal: null });

    expect(events.at(-2)).toEqual({ kind: "turn_end", outcome: "stopped" });
  });

  it("stops at once while still starting, and gets another process ready", async () => {
    const { session, cli, kinds, started } = setup();
    session.send(hello);

    session.stop();

    expect(kinds().slice(-2)).toEqual(["turn_end", "status:idle"]);
    expect(cli().isKilled).toBe(true);
    await vi.waitFor(() => {
      expect(started).toHaveLength(2);
    });
    // Claude never had the message, so there is nothing to resume.
    expect(cli().start).toEqual(start);
    expect(session.send(hello).ok).toBe(true);
    expect(started).toHaveLength(2);
  });

  it("starts nothing after a stop when the chat goes meanwhile (S22)", async () => {
    const { session, started } = setup();
    session.send(hello);

    session.stop();
    await session.dispose();

    expect(started.map((each) => each.isKilled)).toEqual([true]);
  });

  it("does nothing on stop when no turn is running", () => {
    const { session, started } = setup();

    session.stop();

    expect(started).toHaveLength(0);
    expect(session.state).toBe("idle");
  });

  it("sends mode and model changes to a live process", () => {
    const { session, cli } = running();

    session.setMode("plan");
    session.setModel("haiku");

    expect(cli().messages.slice(-2)).toMatchObject([
      { request: { subtype: "set_permission_mode", mode: "plan" } },
      { request: { subtype: "set_model", model: "haiku" } },
    ]);
  });

  it("uses mode and model changes made with no process at the next start", () => {
    const { session, cli } = setup();

    session.setMode("acceptEdits");
    session.setModel("opus");
    session.send(hello);

    expect(cli().start).toMatchObject({
      mode: "acceptEdits",
      model: "opus",
    });
  });

  it("ignores lines and exit from a process it has let go", async () => {
    const { session, cli, events } = running();
    const old = cli();
    await session.dispose();
    const count = events.length;

    old.say(RESULT);
    old.exit({ code: 0, signal: null });

    expect(events).toHaveLength(count);
  });
});

describe("Session with recorded CLI output (2.1.355)", () => {
  function replay(name: string) {
    const context = setup();
    context.session.send(hello);
    const lines = readFileSync(`tests/fakes/fixtures/${name}.ndjson`, "utf8")
      .split("\n")
      .filter((line) => line !== "");
    for (const line of lines) {
      context.cli().say(line);
      if (context.session.state === "waiting_approval") {
        const asked = context.events.findLast(
          (event) => event.kind === "approval_request",
        );
        context.session.answerApproval(asked?.requestId ?? "", {
          behavior: "deny",
        });
      }
    }
    return context;
  }

  it("shows a denied write and the reply after it", () => {
    const { session, events } = replay("approval-denied");

    expect(session.state).toBe("idle");
    expect(events).toContainEqual(
      expect.objectContaining({ kind: "tool_result", denied: true }),
    );
    expect(events).toContainEqual(
      expect.objectContaining({ kind: "assistant_text", text: "denied" }),
    );
    expect(events.at(-2)).toEqual({ kind: "turn_end", outcome: "done" });
  });

  it("reports a missing login", () => {
    const { events } = replay("not-logged-in");

    expect(events).toContainEqual(
      expect.objectContaining({
        kind: "notice",
        code: "CLAUDE_NOT_LOGGED_IN",
      }),
    );
    expect(events.at(-2)).toMatchObject({ outcome: "error" });
  });

  it("reports a lost session", () => {
    const { events } = replay("lost-session");

    expect(events).toContainEqual(
      expect.objectContaining({ kind: "notice", code: "SESSION_LOST" }),
    );
  });

  it("keeps the partial text of an interrupted reply", () => {
    const { events } = replay("interrupt");

    expect(events).toContainEqual(
      expect.objectContaining({ kind: "assistant_text", text: "1" }),
    );
  });
});

describe("Session warm-up", () => {
  it("starts one process, says nothing and sends nothing", () => {
    const { session, started, events, cli } = setup();

    session.warm();
    session.warm();

    expect(started).toHaveLength(1);
    expect(
      cli().written.filter((line) => line.includes('"type":"user"')),
    ).toEqual([]);
    expect(events).toEqual([]);
    expect(session.state).toBe("idle");
  });

  it("is used by the first message", () => {
    const { session, started, cli } = setup();
    session.warm();

    session.send(hello);

    expect(started).toHaveLength(1);
    expect(
      cli().written.filter((line) => line.includes('"type":"user"')),
    ).toHaveLength(1);
  });

  it("starts again for the message if the warmed process died", () => {
    const { session, started, cli, kinds } = setup();
    session.warm();
    cli().exit({ code: 1, signal: null });

    session.send(hello);

    expect(started).toHaveLength(2);
    expect(kinds()).toEqual(["user_message", "status:starting"]);
  });
});

describe("models and effort (F10)", () => {
  const answer = (response: Record<string, unknown>) => ({
    type: "control_response",
    response: { subtype: "success", request_id: "x", response },
  });
  const MODELS = answer({
    models: [
      { value: "default", resolvedModel: "claude-b", displayName: "Default" },
      {
        value: "opus",
        resolvedModel: "claude-a",
        displayName: "Opus 9",
        supportedEffortLevels: ["low", "max", "turbo"],
      },
      {
        value: "old",
        resolvedModel: "claude-b",
        displayName: "Old 1",
        overflow: true,
      },
    ],
    account: { email: "someone@example.com" },
  });
  const APPLIED = answer({ applied: { model: "claude-b", effort: "medium" } });

  it("asks the started process once and keeps only what the menu needs", async () => {
    const { session, cli } = setup();
    session.warm();

    const first = session.catalog();
    const second = session.catalog();
    cli().say(MODELS);
    cli().say(APPLIED);

    expect(cli().written.join()).toContain('"subtype":"initialize"');
    expect(cli().written).toHaveLength(2);
    expect(await second).toBe(await first);
    expect(await first).toEqual({
      models: [
        { value: "opus", name: "Opus 9", effortLevels: ["low", "max"] },
        { value: "old", name: "Old 1", effortLevels: [], isOlder: true },
      ],
      defaultModel: "Old 1",
      defaultEffort: "medium",
    });
  });

  it("is empty without a process, or when it ends first", async () => {
    const { session, cli, started } = setup();
    expect(await session.catalog()).toEqual({ models: [] });
    expect(started).toHaveLength(0);

    session.warm();
    const asked = session.catalog();
    cli().exit({ code: 1, signal: null });

    expect(await asked).toEqual({ models: [] });
  });

  it("changes effort in the running process", () => {
    const { session, cli } = running();

    session.setEffort("high");
    session.setEffort("default");

    expect(cli().written.at(-2)).toContain('"effortLevel":"high"');
    expect(cli().written.at(-1)).toContain('"effortLevel":null');
  });
});

describe("always allow (F4, S27)", () => {
  const ask = (toolName: string, suggestions: readonly unknown[]) => {
    const context = running();
    context.cli().say({
      ...ASK,
      request: {
        ...ASK.request,
        tool_name: toolName,
        input: { file_path: "a.txt", url: "https://example.com/" },
        permission_suggestions: suggestions,
      },
    });
    const offered = () =>
      context.events.flatMap((event) =>
        event.kind === "approval_request" ? [event.canAlwaysAllow] : [],
      );
    return { ...context, offered };
  };
  const rule = (toolName: string) => ({
    type: "addRules",
    behavior: "allow",
    destination: "localSettings",
    rules: [{ toolName, ruleContent: "domain:example.com" }],
  });
  const acceptEdits = {
    type: "setMode",
    mode: "acceptEdits",
    destination: "session",
  };
  const always = { behavior: "allowAlways" } as const;

  it("sends the suggested rule for this session only", () => {
    const { session, cli, offered } = ask("WebFetch", [rule("WebFetch")]);

    expect(offered()).toEqual([true]);
    expect(session.answerApproval("r1", always).ok).toBe(true);

    const sent = cli().written.at(-1) ?? "";
    expect(sent).toContain('"destination":"session"');
    expect(sent).not.toContain("localSettings");
  });

  it("moves the chat to accept edits when that is the suggestion", () => {
    const { session, events } = ask("Edit", [acceptEdits]);

    session.answerApproval("r1", always);

    expect(events).toContainEqual({
      kind: "mode_changed",
      mode: "acceptEdits",
    });
  });

  it.each([
    ["Bash", [rule("Bash")]],
    ["PowerShell", [acceptEdits]],
    ["mcp__shell__run", [rule("mcp__shell__run")]],
    ["WebFetch", [rule("Bash")]],
    ["Edit", [{ ...acceptEdits, mode: "bypassPermissions" }]],
    ["Edit", [{ type: "addDirectories", directories: ["C:\\"] }]],
    ["Edit", []],
  ])("is not offered for %s with %j", (toolName, suggestions) => {
    const { session, offered } = ask(toolName, suggestions);

    expect(offered()).toEqual([false]);
    expect(session.answerApproval("r1", always).ok).toBe(false);
    // Still pending, so it can be answered properly.
    expect(session.answerApproval("r1", { behavior: "deny" }).ok).toBe(true);
  });
});

describe("the file of a pending request (F4)", () => {
  it("names it only while the request is open", () => {
    const { session, cli } = running();
    cli().say(ASK);

    expect(session.pendingFile("r1")).toBe("a.txt");
    expect(session.pendingFile("r2")).toBeUndefined();

    session.answerApproval("r1", { behavior: "deny" });
    expect(session.pendingFile("r1")).toBeUndefined();
  });
});

describe("the mode Claude Code reports (F5, S28)", () => {
  const status = (permissionMode: string) => ({
    type: "system",
    subtype: "status",
    permissionMode,
  });
  const modes = (events: readonly ChatEvent[]) =>
    events.flatMap((event) =>
      event.kind === "mode_changed" ? [event.mode] : [],
    );

  it("follows a change it did not ask for", () => {
    const { cli, events } = running();

    cli().say(status("plan"));
    cli().say(status("default"));

    expect(modes(events)).toEqual(["plan", "manual"]);
  });

  it("says nothing for the mode it already has, or one it never offers", () => {
    const { cli, events } = running();

    cli().say(status("default"));
    cli().say(status("bypassPermissions"));

    expect(modes(events)).toEqual([]);
  });
});

describe("approving a plan (F5, S28)", () => {
  it("moves to Manual in the same reply, whatever the mode was before", () => {
    const { session, cli } = running();
    cli().say({
      type: "control_request",
      request_id: "r1",
      request: {
        subtype: "can_use_tool",
        tool_name: "ExitPlanMode",
        input: { plan: "do it" },
        tool_use_id: "t1",
      },
    });

    session.answerApproval("r1", { behavior: "allow" });

    expect(cli().written.at(-1)).toContain(
      '"updatedPermissions":[{"type":"setMode","mode":"default","destination":"session"}]',
    );
  });
});

describe("attachments in a message (F7)", () => {
  it("sends images as blocks, lists files, and reports what was attached", () => {
    const { session, cli, events } = running();
    cli().say({ type: "result", subtype: "success", is_error: false });
    const attachments = [
      { attachmentId: "a", name: "a.txt", kind: "file", size: 2 },
    ] as const;

    session.send({
      text: "look",
      images: [{ mediaType: "image/png", data: "AAAA" }],
      files: ["C:\\data\\a.txt"],
      attachments,
    });

    expect(cli().messages.at(-1)).toMatchObject({
      message: {
        content: [
          { type: "image" },
          { type: "text", text: "look\n\nAttached files:\nC:\\data\\a.txt" },
        ],
      },
    });
    expect(events).toContainEqual({
      kind: "user_message",
      text: "look",
      attachments,
    });
  });
});

describe("project instructions (F19)", () => {
  it("tells every chat how to make files, with or without them (F41)", () => {
    const { factory, started } = fakeTransports();
    const session = new Session(factory, start, new FakeLogger());

    session.send(hello);

    expect(started[0]?.written[0]).toContain("save it in the working folder");
  });

  it("tells a chat where the app's Python is, when it has one (S50)", () => {
    const { factory, started } = fakeTransports();
    const python = "C:\\Apps\\My App\\python\\python.exe";
    const session = new Session(
      factory,
      { ...start, python },
      new FakeLogger(),
    );

    session.send(hello);

    const first = started[0]?.written[0] ?? "";
    expect(first).toContain("C:/Apps/My App/python/python.exe");
    expect(first).toContain("python-pptx");
    // Its own words about finding a library are not needed then.
    expect(first).not.toContain("listing npm's packages");
  });

  it("are sent before the first message, once, with no argument", () => {
    const { factory, started } = fakeTransports();
    const session = new Session(
      factory,
      { ...start, instructions: "Be brief" },
      new FakeLogger(),
    );

    session.send(hello);
    void session.catalog();

    const written = started[0]?.written ?? [];
    expect(written[0]).toContain('the user has open.\\n\\nBe brief"');
    expect(written.filter((line) => line.includes("initialize"))).toHaveLength(
      1,
    );
    expect(written.at(-1)).toContain("hello");
  });
});

describe("answering a question (F36, S23, S25)", () => {
  const input = {
    questions: [{ question: "Which colour?", options: [{ label: "Red" }] }],
  };
  function questioned() {
    const context = running();
    context.cli().say({
      type: "control_request",
      request_id: "q1",
      request: {
        subtype: "can_use_tool",
        tool_name: "AskUserQuestion",
        input,
        tool_use_id: "t1",
      },
    });
    return context;
  }
  const answers = { "Which colour?": "Red" };

  it("reports the questions with the request", () => {
    expect(questioned().events).toContainEqual(
      expect.objectContaining({
        kind: "approval_request",
        questions: [expect.objectContaining({ question: "Which colour?" })],
      }),
    );
  });

  it("sends the input unchanged with the answers added, and records them", () => {
    const { session, cli, events } = questioned();

    expect(
      session.answerApproval("q1", { behavior: "answer", answers }).ok,
    ).toBe(true);

    expect(JSON.parse(cli().written.at(-1) ?? "")).toMatchObject({
      response: {
        response: { behavior: "allow", updatedInput: { ...input, answers } },
      },
    });
    expect(events).toContainEqual({
      kind: "approval_answer",
      requestId: "q1",
      decision: "allow",
      answers,
    });
  });

  it("refuses an answer to a question that was not asked", () => {
    const { session, cli } = questioned();
    const before = cli().written.length;

    const sent = session.answerApproval("q1", {
      behavior: "answer",
      answers: { "Delete everything?": "Yes" },
    });

    expect(sent.ok).toBe(false);
    expect(cli().written).toHaveLength(before);
  });

  it("refuses answers for a request that asks nothing", () => {
    const { session, cli } = asking();
    const before = cli().written.length;

    expect(
      session.answerApproval("r1", { behavior: "answer", answers }).ok,
    ).toBe(false);
    expect(cli().written).toHaveLength(before);
  });
});

describe("rewinding files (F49)", () => {
  const rewound = (requestId: string, response: unknown) => ({
    type: "control_response",
    response: { subtype: "success", request_id: requestId, response },
  });
  const Line = z.object({
    request_id: z.string().optional(),
    request: z.looseObject({ subtype: z.string() }).optional(),
  });
  const sent = (lines: readonly string[]) =>
    lines
      .map((line) => Line.parse(JSON.parse(line)))
      .find((line) => line.request?.subtype === "rewind_files");

  it("marks a message with its checkpoint, for Claude Code and the chat", () => {
    const { session, cli, events } = setup();

    session.send({ ...hello, checkpoint: "u-1" });

    expect(cli().written.join()).toContain('"uuid":"u-1"');
    expect(events[0]).toMatchObject({ checkpoint: "u-1" });
  });

  it("starts a process if none runs, and gives the files", async () => {
    const { session, cli } = setup();

    const done = session.rewind("u-1", true);
    const asked = sent(cli().written);
    cli().say(
      rewound(asked?.request_id ?? "", {
        canRewind: true,
        filesChanged: ["C:\\work\\a.ts"],
      }),
    );

    expect(asked?.request).toEqual({
      subtype: "rewind_files",
      user_message_id: "u-1",
      dry_run: true,
    });
    expect(await done).toEqual({ ok: true, value: ["C:\\work\\a.ts"] });
  });

  it.each([
    ["refuses", { canRewind: false, error: "No checkpoint" }],
    ["answers with nonsense", "yes"],
  ])("fails when Claude Code %s", async (_, response) => {
    const { session, cli } = setup();

    const done = session.rewind("u-1", false);
    cli().say(rewound(sent(cli().written)?.request_id ?? "", response));

    expect((await done).ok).toBe(false);
  });

  it("fails on an error answer and when the process ends first", async () => {
    const { session, cli } = setup();
    const refused = session.rewind("u-1", true);
    cli().say({
      type: "control_response",
      response: {
        subtype: "error",
        request_id: sent(cli().written)?.request_id,
        error: "No file checkpoint found for this message.",
      },
    });
    expect((await refused).ok).toBe(false);

    const unanswered = session.rewind("u-1", true);
    cli().exit({ code: 1, signal: null });

    expect((await unanswered).ok).toBe(false);
  });

  it("counts as rewinding until it is answered, and not after", async () => {
    const { session, cli } = setup();
    const done = session.rewind("u-1", false);
    expect(session.isRewinding).toBe(true);

    cli().say(
      rewound(sent(cli().written)?.request_id ?? "", {
        canRewind: true,
        skippedLinks: 1,
      }),
    );

    // A link left as it was: the files are not all back.
    expect((await done).ok).toBe(false);
    expect(session.isRewinding).toBe(false);
  });

  it("does nothing during a turn", async () => {
    const { session, cli } = running();

    expect(await session.rewind("u-1", false)).toMatchObject({
      error: { code: "SESSION_BUSY" },
    });
    expect(sent(cli().written)).toBeUndefined();
  });
});
