/**
 * The stand-in for claude.exe in the end-to-end build only (07 §8). What the message
 * contains picks the script: "slow" never finishes until stopped, "approve" asks for
 * permission; anything else gets the sample reply.
 */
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

export const scriptedTransports: TransportFactory = () => {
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
          models: [],
          commands: [{ name: "review", description: "Reviews a change" }],
        });
      }
      if (line.includes('"mcp_status"')) {
        answer({ mcpServers: [{ name: "docs", status: "connected" }] });
      }
      if (line.includes('"get_settings"')) {
        answer({ applied: { model: "scripted", effort: null } });
      }
      if (!line.startsWith('{"type":"user"')) return;
      say({ type: "system", subtype: "init" });
      if (line.includes("slow")) {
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
