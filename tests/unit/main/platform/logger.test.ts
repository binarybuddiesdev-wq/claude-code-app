import { describe, expect, it } from "vitest";
import {
  ConsoleLogger,
  type LogOutput,
} from "../../../../src/main/platform/logger";

type Level = keyof LogOutput;

function recordingOutput(): { output: LogOutput; lines: [Level, string][] } {
  const lines: [Level, string][] = [];
  const output: LogOutput = {
    debug: (line) => lines.push(["debug", line]),
    info: (line) => lines.push(["info", line]),
    warn: (line) => lines.push(["warn", line]),
    error: (line) => lines.push(["error", line]),
  };
  return { output, lines };
}

describe("ConsoleLogger", () => {
  it.each<Level>(["debug", "info", "warn", "error"])(
    "writes a %s entry to the matching output level as one JSON line",
    (level) => {
      const { output, lines } = recordingOutput();
      const logger = new ConsoleLogger(output);

      logger[level]("app.ready", { windowId: 1 });

      expect(lines).toEqual([
        [level, JSON.stringify({ windowId: 1, level, event: "app.ready" })],
      ]);
    },
  );

  it("writes an entry without fields", () => {
    const { output, lines } = recordingOutput();

    new ConsoleLogger(output).info("app.quit");

    expect(lines).toEqual([
      ["info", JSON.stringify({ level: "info", event: "app.quit" })],
    ]);
  });

  it("does not let fields overwrite the level or the event name", () => {
    const { output, lines } = recordingOutput();

    new ConsoleLogger(output).warn("ipc.rejected", {
      level: "debug",
      event: "other",
    });

    expect(JSON.parse(lines[0]?.[1] ?? "")).toEqual({
      level: "warn",
      event: "ipc.rejected",
    });
  });
});
