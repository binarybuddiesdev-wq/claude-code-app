import { describe, expect, it } from "vitest";
import {
  applyEvent,
  emptyChat,
} from "../../../src/renderer/stores/apply-event";
import type { ChatEvent } from "../../../src/shared/chat";

const run = (...events: ChatEvent[]) => events.reduce(applyEvent, emptyChat);
const user: ChatEvent = { kind: "user_message", text: "hi" };
const delta = (text: string, messageId = "m1"): ChatEvent => ({
  kind: "assistant_text_delta",
  messageId,
  text,
});
const full = (text: string, messageId = "m1"): ChatEvent => ({
  kind: "assistant_text",
  messageId,
  text,
});

describe("applyEvent", () => {
  it("adds the user message and remembers it for retry", () => {
    const view = run(user);

    expect(view.items).toEqual([{ id: 0, kind: "user", text: "hi" }]);
    expect(view.lastUserText).toBe("hi");
  });

  it("grows a streaming reply, then replaces it with the complete text", () => {
    expect(run(delta("Hel"), delta("lo")).items).toMatchObject([
      { kind: "assistant", text: "Hello", isStreaming: true, isLive: true },
    ]);
    expect(run(delta("Hel"), full("Hello!")).items).toEqual([
      {
        id: 0,
        kind: "assistant",
        messageId: "m1",
        text: "Hello!",
        isStreaming: false,
        isLive: true,
      },
    ]);
  });

  it("keeps each block of one message", () => {
    const view = run(full("one"), delta("tw"), full("two"));

    expect(view.items.map((item) => item.id)).toEqual([0, 1]);
    expect(view.items).toMatchObject([{ text: "one" }, { text: "two" }]);
  });

  it("starts a new item for a delta of another message", () => {
    expect(run(delta("a"), delta("b", "m2")).items).toHaveLength(2);
  });

  it("follows the status", () => {
    expect(run({ kind: "status", status: "thinking" }).status).toBe("thinking");
  });

  it("shows an error once when it already arrived as the reply", () => {
    const view = run(full("Out of credits."), {
      kind: "turn_end",
      outcome: "error",
      error: "Out of credits.",
    });

    expect(view.items).toMatchObject([{ kind: "assistant" }]);
  });

  it("marks a stopped reply and ends its streaming (F6)", () => {
    const view = run(delta("par"), { kind: "turn_end", outcome: "stopped" });

    expect(view.items).toMatchObject([
      { kind: "assistant", isStreaming: false },
      { kind: "stopped" },
    ]);
    expect(view.status).toBe("idle");
  });

  it("adds nothing when a turn ends well", () => {
    expect(
      run(full("a"), { kind: "turn_end", outcome: "done" }).items,
    ).toHaveLength(1);
  });

  it("shows a failed turn's text", () => {
    const view = run({
      kind: "turn_end",
      outcome: "error",
      error: "usage limit",
    });

    expect(view.items).toMatchObject([{ kind: "error", text: "usage limit" }]);
  });

  it("does not repeat an error already explained by a notice", () => {
    const view = run(
      { kind: "notice", text: "Not logged in", code: "CLAUDE_NOT_LOGGED_IN" },
      { kind: "turn_end", outcome: "error", error: "Not logged in" },
    );

    expect(view.items).toHaveLength(1);
  });

  it("keeps a notice without a code", () => {
    expect(run({ kind: "notice", text: "note" }).items).toEqual([
      { id: 0, kind: "notice", text: "note" },
    ]);
  });

  it("keeps an approval request until it is answered, then records the answer", () => {
    const ask: ChatEvent = {
      kind: "approval_request",
      requestId: "r",
      toolUseId: "t",
      toolName: "Bash",
      input: { command: "ls" },
      canAlwaysAllow: false,
    };

    expect(run(ask).items).toEqual([
      {
        id: 0,
        kind: "approval",
        requestId: "r",
        toolUseId: "t",
        toolName: "Bash",
        input: { command: "ls" },
        canAlwaysAllow: false,
      },
    ]);
    expect(
      run(ask, { kind: "approval_answer", requestId: "r", decision: "allow" })
        .items,
    ).toMatchObject([{ kind: "approval", decision: "allow" }]);
  });

  it("shows each tool call, then its result", () => {
    const call: ChatEvent = {
      kind: "tool_call",
      toolUseId: "t",
      toolName: "Bash",
      input: { command: "ls" },
    };
    const result: ChatEvent = {
      kind: "tool_result",
      toolUseId: "t",
      content: "a.txt",
      isError: false,
      denied: false,
    };

    expect(run(call).items).toMatchObject([{ kind: "tool", toolName: "Bash" }]);
    expect(run(call, result).items).toMatchObject([
      { kind: "tool", result: { content: "a.txt" } },
    ]);
  });

  it("keeps thinking as its own step, and drops an empty one (F3)", () => {
    expect(run({ kind: "thinking", text: "hm" }).items).toMatchObject([
      { kind: "thinking", text: "hm" },
    ]);
    expect(run({ kind: "thinking", text: "" }).items).toEqual([]);
  });
});
