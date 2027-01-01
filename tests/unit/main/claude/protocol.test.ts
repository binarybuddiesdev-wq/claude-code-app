import { describe, expect, it } from "vitest";
import {
  allowLine,
  denyLine,
  interruptLine,
  parseLine,
  setModeLine,
  setModelLine,
  unsupportedRequestLine,
  userMessageLine,
} from "../../../../src/main/claude/protocol";

const parse = (message: unknown) => parseLine(JSON.stringify(message));
const assistant = (content: unknown[], extra: object = {}) => ({
  type: "assistant",
  message: { id: "m1", content },
  parent_tool_use_id: null,
  ...extra,
});
const stream = (event: unknown, parent: string | null = null) => ({
  type: "stream_event",
  event,
  parent_tool_use_id: parent,
});

describe("parseLine", () => {
  it.each([
    ["not json", "{oops", "not-json"],
    ["a non-object", "[1]", "malformed"],
    ["an unknown type", '{"type":"brand_new"}', "brand_new"],
    [
      "an unknown system subtype",
      '{"type":"system","subtype":"ui_invalidate"}',
      "system/ui_invalidate",
    ],
    ["a known type with a wrong shape", '{"type":"assistant"}', "assistant"],
  ])("ignores %s without throwing", (_name, line, label) => {
    expect(parseLine(line)).toEqual({ kind: "ignored", label });
  });

  it("reads init and thinking tokens", () => {
    expect(parse({ type: "system", subtype: "init", extra: 1 })).toEqual({
      kind: "init",
    });
    expect(parse({ type: "system", subtype: "thinking_tokens" })).toEqual({
      kind: "thinking",
    });
  });

  it("turns each assistant block into its event", () => {
    const message = assistant([
      { type: "thinking", thinking: "hm" },
      { type: "text", text: "hi" },
      { type: "tool_use", id: "t1", name: "Read", input: { file_path: "a" } },
      { type: "something_new" },
    ]);

    expect(parse(message)).toEqual({
      kind: "events",
      events: [
        { kind: "thinking", text: "hm" },
        { kind: "assistant_text", messageId: "m1", text: "hi" },
        {
          kind: "tool_call",
          toolUseId: "t1",
          toolName: "Read",
          input: { file_path: "a" },
        },
      ],
    });
  });

  it("reads an authentication failure as its own kind", () => {
    const message = assistant([{ type: "text", text: "Not logged in" }], {
      error: "authentication_failed",
    });

    expect(parse(message)).toEqual({
      kind: "auth_failed",
      text: "Not logged in",
    });
  });

  const edited = (
    result: Record<string, unknown>,
    ids: readonly string[] = ["t1"],
  ) => {
    const parsed = parse({
      type: "user",
      message: {
        content: ids.map((id) => ({
          type: "tool_result",
          tool_use_id: id,
          content: "ok",
        })),
      },
      tool_use_result: {
        oldString: "three",
        originalFile: "one\r\ntwo\r\nthree\r\n",
        replaceAll: false,
        ...result,
      },
    });
    return parsed.kind === "events" ? parsed.events : [];
  };

  it("says on which line an edit began (F38)", () => {
    expect(edited({})).toEqual([expect.objectContaining({ firstLine: 3 })]);
    // Claude Code writes "\n" where the file has "\r\n".
    expect(edited({ oldString: "two\nthree" })).toEqual([
      expect.objectContaining({ firstLine: 2 }),
    ]);
  });

  it.each([
    ["every match was replaced", { replaceAll: true }],
    ["the text is not in the file", { oldString: "nine" }],
    ["there was no old text", { oldString: "" }],
    ["the file is not given", { originalFile: null }],
  ])("numbers no line when %s", (_name, result) => {
    expect(edited(result)[0]).not.toHaveProperty("firstLine");
  });

  it("numbers no line when one message holds two results", () => {
    for (const event of edited({}, ["t1", "t2"])) {
      expect(event).not.toHaveProperty("firstLine");
    }
  });

  it("reads tool results, joining text blocks and naming other blocks", () => {
    const message = {
      type: "user",
      message: {
        content: [
          { type: "tool_result", tool_use_id: "t1", content: "plain" },
          {
            type: "tool_result",
            tool_use_id: "t2",
            is_error: true,
            content: [{ type: "text", text: "a" }, { type: "image" }],
          },
          { type: "tool_result", tool_use_id: "t3" },
          { type: "text", text: "[Request interrupted by user]" },
        ],
      },
    };
    const result = (toolUseId: string, content: string, isError: boolean) => ({
      kind: "tool_result",
      toolUseId,
      content,
      isError,
      denied: false,
    });

    expect(parse(message)).toEqual({
      kind: "events",
      events: [
        result("t1", "plain", false),
        result("t2", "a\n[image]", true),
        result("t3", "", false),
      ],
    });
  });

  it("ignores a user message whose content is plain text", () => {
    expect(parse({ type: "user", message: { content: "x" } })).toEqual({
      kind: "events",
      events: [],
    });
  });

  it("hides the inner messages of a sub-agent", () => {
    const inner = assistant([{ type: "text", text: "inner" }], {
      parent_tool_use_id: "t9",
    });

    expect(parse(inner)).toEqual({ kind: "ignored", label: "sub-agent" });
    expect(parse(stream({ type: "message_stop" }, "t9"))).toEqual({
      kind: "ignored",
      label: "sub-agent",
    });
  });

  it("reads the streaming events it uses", () => {
    expect(
      parse(stream({ type: "message_start", message: { id: "m1" } })),
    ).toEqual({ kind: "message_start", messageId: "m1" });
    expect(
      parse(
        stream({
          type: "content_block_delta",
          delta: { type: "text_delta", text: "a" },
        }),
      ),
    ).toEqual({ kind: "text_delta", text: "a" });
    expect(
      parse(
        stream({
          type: "content_block_delta",
          delta: { type: "thinking_delta", thinking: "a" },
        }),
      ),
    ).toEqual({ kind: "thinking" });
    expect(parse(stream({ type: "message_stop" }))).toEqual({
      kind: "ignored",
      label: "stream_event/message_stop",
    });
  });

  it("reads an approval request", () => {
    const request = {
      type: "control_request",
      request_id: "r1",
      request: {
        subtype: "can_use_tool",
        tool_name: "Write",
        input: { file_path: "a" },
        tool_use_id: "t1",
      },
    };

    expect(parse(request)).toEqual({
      kind: "approval_request",
      requestId: "r1",
      toolUseId: "t1",
      toolName: "Write",
      input: { file_path: "a" },
      suggestions: [],
    });
  });

  it.each([
    ["an unknown request", { subtype: "new_thing" }],
    ["a permission request it cannot read", { subtype: "can_use_tool" }],
  ])("reports %s as unsupported so it can be refused", (_name, request) => {
    expect(
      parse({ type: "control_request", request_id: "r1", request }),
    ).toEqual({ kind: "unsupported_request", requestId: "r1" });
  });

  describe("a question of Claude's (F36)", () => {
    const option = (label: string) => ({
      label,
      description: `about ${label}`,
    });
    const asks = (input: unknown, toolName = "AskUserQuestion") =>
      parse({
        type: "control_request",
        request_id: "r1",
        request: {
          subtype: "can_use_tool",
          tool_name: toolName,
          input,
          tool_use_id: "t1",
        },
      });
    const colour = {
      question: "Which colour?",
      header: "Colour",
      multiSelect: false,
      options: [option("Red"), option("Blue")],
    };

    it("reads the questions and their options", () => {
      expect(
        asks({
          questions: [
            colour,
            {
              question: "Which fruit?",
              multiSelect: true,
              options: [{ label: "Fig" }],
            },
          ],
        }),
      ).toMatchObject({
        questions: [
          {
            question: "Which colour?",
            isMultiple: false,
            options: [option("Red"), option("Blue")],
          },
          {
            question: "Which fruit?",
            isMultiple: true,
            options: [{ label: "Fig", description: "" }],
          },
        ],
      });
    });

    it.each([
      ["no list", {}],
      ["an empty list", { questions: [] }],
      ["a question with no options", { questions: [{ question: "a" }] }],
      ["the same question twice", { questions: [colour, colour] }],
      [
        "the same option twice",
        { questions: [{ ...colour, options: [option("a"), option("a")] }] },
      ],
      [
        "a question too long to answer",
        { questions: [{ ...colour, question: "a".repeat(4001) }] },
      ],
      [
        "options too long to send together",
        {
          questions: [
            {
              ...colour,
              options: [option("a".repeat(3000)), option("b".repeat(3000))],
            },
          ],
        },
      ],
      [
        "more options than letters",
        {
          questions: [
            {
              ...colour,
              options: Array.from({ length: 26 }, (_, i) => option(String(i))),
            },
          ],
        },
      ],
    ])("leaves %s to the plain card", (_name, input) => {
      expect(asks(input)).toMatchObject({ kind: "approval_request" });
      expect(asks(input)).not.toHaveProperty("questions");
    });

    it("reads none from another tool", () => {
      expect(asks({ questions: [colour] }, "mcp__a__ask")).not.toHaveProperty(
        "questions",
      );
    });
  });

  it("reads a successful result", () => {
    expect(
      parse({
        type: "result",
        subtype: "success",
        is_error: false,
        result: "ok",
      }),
    ).toEqual({
      kind: "result",
      isError: false,
      isSessionLost: false,
      text: "ok",
    });
  });

  it("reads a lost session from the result", () => {
    expect(
      parse({
        type: "result",
        is_error: true,
        errors: ["a", "b"],
        startup_failure_reason: "resume_target_not_found",
      }),
    ).toEqual({
      kind: "result",
      isError: true,
      isSessionLost: true,
      text: "a\nb",
    });
  });

  it("reads a refused control request, and ignores an accepted one", () => {
    expect(
      parse({
        type: "control_response",
        response: { subtype: "error", request_id: "r", error: "no" },
      }),
    ).toEqual({ kind: "control_error", text: "no" });
    expect(
      parse({
        type: "control_response",
        response: { subtype: "success", request_id: "r" },
      }),
    ).toEqual({ kind: "ignored", label: "control_response" });
  });
});

describe("outgoing lines", () => {
  const decode = (line: string): unknown => JSON.parse(line);

  it("puts images before the text", () => {
    const line = userMessageLine({
      text: "what?",
      images: [{ mediaType: "image/png", data: "AAAA" }],
    });

    expect(decode(line)).toEqual({
      type: "user",
      message: {
        role: "user",
        content: [
          {
            type: "image",
            source: { type: "base64", media_type: "image/png", data: "AAAA" },
          },
          { type: "text", text: "what?" },
        ],
      },
    });
  });

  it("keeps user text out of the line structure", () => {
    const line = userMessageLine({ text: 'a\n{"type":"x"}', images: [] });

    expect(line).not.toContain("\n");
  });

  it("answers allow with the request's input unchanged", () => {
    expect(decode(allowLine("r1", { command: "dir" }))).toEqual({
      type: "control_response",
      response: {
        subtype: "success",
        request_id: "r1",
        response: { behavior: "allow", updatedInput: { command: "dir" } },
      },
    });
  });

  it("answers deny with a message", () => {
    expect(decode(denyLine("r1", "no thanks"))).toMatchObject({
      response: { response: { behavior: "deny", message: "no thanks" } },
    });
  });

  it("refuses an unsupported request with an error", () => {
    expect(decode(unsupportedRequestLine("r1"))).toMatchObject({
      response: { subtype: "error", request_id: "r1" },
    });
  });

  it.each([
    [interruptLine("c1"), { subtype: "interrupt" }],
    [
      setModeLine("c1", "plan"),
      { subtype: "set_permission_mode", mode: "plan" },
    ],
    [setModelLine("c1", "haiku"), { subtype: "set_model", model: "haiku" }],
    [setModelLine("c1", "default"), { subtype: "set_model" }],
  ])("builds the control request %s", (line, request) => {
    expect(decode(line)).toEqual({
      type: "control_request",
      request_id: "c1",
      request,
    });
  });
});

describe("a command's own answer (F23)", () => {
  const said = (model: string, text: string) =>
    parseLine(
      JSON.stringify({
        type: "assistant",
        message: { id: "m", model, content: [{ type: "text", text }] },
      }),
    );
  const text = "Sessions:\nOne\nTwo\n\n| a |\n| - |";

  it("keeps its lines, leaving tables and a model's reply alone", () => {
    expect(said("<synthetic>", text)).toMatchObject({
      events: [{ text: "Sessions:  \nOne  \nTwo\n\n| a |\n| - |" }],
    });
    expect(said("claude-opus-9", text)).toMatchObject({ events: [{ text }] });
  });
});
