/**
 * The stand-in for claude.exe in the end-to-end build only (07 §8). What the message
 * contains picks the script: "slow" never finishes until stopped, "approve" asks for
 * permission, "question" asks two questions, "steps" runs a tool, "make a file" writes one
 * in the chat's folder, "write code" a source file with its step; anything else gets the
 * sample reply.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { ExitInfo, TransportFactory } from "../../src/main/ports";

export const SAMPLE_REPLY = [
  "## Sample",
  "",
  "| a | b |",
  "| - | - |",
  "| 1 | 2 |",
  "",
  "- first",
  "- second",
  "",
  "```js",
  "const answer = 42;",
  "```",
  "",
  "<script>window.injected = 1</script>",
  '<img src=x onerror="window.injected = 2">',
  "",
  "![remote](https://example.com/pixel.png)",
  "[site](https://example.com/) [file](file:///C:/Windows/win.ini)",
].join("\n");

const option = (label: string, description: string) => ({ label, description });
const QUESTIONS = [
  {
    question: "Which color do you like?",
    multiSelect: false,
    options: [
      option("Red", "Warm, bold and energetic"),
      option("Green", "Fresh, natural and calming"),
      option("Blue", "Cool, clear and peaceful"),
    ],
  },
  {
    question: "Which fruits do you like?",
    multiSelect: true,
    options: [
      option("Apple", "Crisp, with a sweet to tart flavor"),
      option("Pear", "Soft, juicy and mildly sweet"),
    ],
  },
];

const model = (value: string, displayName: string) => ({
  value,
  displayName,
  resolvedModel: value,
  supportedEffortLevels: ["low", "medium", "high"],
});
const soon = (hours: number) =>
  new Date(Date.now() + hours * 3_600_000).toISOString();

const Request = z.object({ request_id: z.string() });

export const scriptedTransports: TransportFactory = (start) => {
  let onLine: (line: string) => void = () => undefined;
  let onExit: (info: ExitInfo) => void = () => undefined;
  const say = (message: unknown) => {
    setTimeout(() => {
      onLine(JSON.stringify(message));
    }, 20);
  };
  const delta = (text: string) => {
    say({
      type: "stream_event",
      event: {
        type: "content_block_delta",
        delta: { type: "text_delta", text },
      },
    });
  };
  const finish = (isError: boolean) => {
    say({ type: "result", is_error: isError, result: "" });
  };
  const reply = (text: string) => {
    say({
      type: "stream_event",
      event: { type: "message_start", message: { id: "m1" } },
    });
    delta(text.slice(0, 10));
    say({
      type: "assistant",
      message: { id: "m1", content: [{ type: "text", text }] },
    });
    finish(false);
  };

  return {
    write(line) {
      if (line.includes('"interrupt"')) finish(true);
      if (line.includes('"behavior":"allow"')) reply("It was allowed.");
      if (line.includes('"behavior":"deny"')) reply("It was denied.");
      const answer = (response: unknown) => {
        say({
          type: "control_response",
          response: { subtype: "success", request_id: "x", response },
        });
      };
      if (line.includes('"initialize"')) {
        answer({
          models: [
            model("fable", "Fable 9"),
            model("opus", "Opus 9"),
            model("sonnet", "Sonnet 9"),
            model("haiku", "Haiku 9"),
            { ...model("claude-opus-8", "Opus 8"), overflow: true },
          ],
          commands: [
            { name: "review", description: "Reviews a change" },
            { name: "compact", description: "Shortens the history" },
          ],
        });
      }
      if (line.includes('"rewind_files"')) {
        const asked = Request.parse(JSON.parse(line));
        say({
          type: "control_response",
          response: {
            subtype: "success",
            request_id: asked.request_id,
            response: {
              canRewind: true,
              filesChanged: [join(start.cwd, "app.ts")],
            },
          },
        });
      }
      if (line.includes('"get_usage"')) {
        answer({
          subscription_type: "pro",
          rate_limits: {
            limits: [
              { group: "session", percent: 18, resets_at: soon(2) },
              { group: "weekly", percent: 96, resets_at: soon(48) },
            ],
          },
        });
      }
      if (line.includes('"mcp_status"')) {
        answer({ mcpServers: [{ name: "docs", status: "connected" }] });
      }
      if (line.includes('"get_settings"')) {
        answer({ applied: { model: "scripted", effort: "medium" } });
      }
      if (!line.startsWith('{"type":"user"')) return;
      say({ type: "system", subtype: "init" });
      if (line.includes("make a file")) {
        writeFileSync(join(start.cwd, "prices.csv"), "item,price\ntea,3\n");
      }
      if (line.includes("write code")) {
        const path = join(start.cwd, "app.ts");
        const content = [
          "export const answer = 42;",
          `// ${"a long line ".repeat(20)}`,
          "",
          "<script>window.injected = 3</script>",
        ].join("\n");
        writeFileSync(path, content);
        say({
          type: "assistant",
          message: {
            id: "w1",
            content: [
              {
                type: "tool_use",
                id: "w1t",
                name: "Write",
                input: { file_path: path, content },
              },
            ],
          },
        });
        say({
          type: "user",
          message: {
            content: [
              { type: "tool_result", tool_use_id: "w1t", content: "ok" },
            ],
          },
        });
        reply("Written.");
      } else if (line.includes("meter")) {
        const limit = (utilization: number) => ({
          utilization,
          resetsAt: 4_000_000_000,
        });
        say({
          type: "rate_limit_event",
          rate_limit_info: {
            unifiedWindows: { five_hour: limit(0.11), seven_day: limit(0.85) },
          },
        });
        say({
          type: "assistant",
          message: {
            id: "meter-1",
            model: "claude-fake",
            content: [
              {
                type: "tool_use",
                id: "m1",
                name: "Edit",
                input: {
                  file_path: "C:\\work\\greet.ts",
                  old_string: "const hello = 1;",
                  new_string: "const hello = 2;\nconst bye = 3;",
                },
              },
            ],
            usage: { input_tokens: 30_000, output_tokens: 0 },
          },
        });
        say({
          type: "user",
          message: {
            content: [
              { type: "tool_result", tool_use_id: "m1", content: "ok" },
            ],
          },
        });
        say({
          type: "result",
          is_error: false,
          result: "",
          modelUsage: { "claude-fake": { contextWindow: 200_000 } },
        });
      } else if (line.includes("steps")) {
        say({
          type: "assistant",
          message: {
            id: "m3",
            content: [
              {
                type: "tool_use",
                id: "t2",
                name: "Bash",
                input: { command: "dir" },
              },
            ],
          },
        });
        say({
          type: "user",
          message: {
            content: [
              { type: "tool_result", tool_use_id: "t2", content: "notes.txt" },
            ],
          },
        });
        reply("Listed.");
      } else if (line.includes("slow")) {
        say({
          type: "stream_event",
          event: { type: "message_start", message: { id: "m2" } },
        });
        delta("partial answer");
      } else if (line.includes("approve")) {
        say({
          type: "control_request",
          request_id: "r1",
          request: {
            subtype: "can_use_tool",
            tool_name: "Write",
            tool_use_id: "t1",
            input: { file_path: "C:\\notes.txt", content: "hello" },
          },
        });
      } else if (line.includes("question")) {
        say({
          type: "control_request",
          request_id: "q1",
          request: {
            subtype: "can_use_tool",
            tool_name: "AskUserQuestion",
            tool_use_id: "t3",
            input: { questions: QUESTIONS },
          },
        });
      } else {
        reply(SAMPLE_REPLY);
      }
    },
    onLine(listener) {
      onLine = listener;
    },
    onStderr() {
      return undefined;
    },
    onExit(listener) {
      onExit = listener;
    },
    kill() {
      onExit({ code: 0, signal: null });
      return Promise.resolve();
    },
  };
};
