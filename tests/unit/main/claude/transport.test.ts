import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import {
  ChildProcessTransport,
  createTransportFactory,
} from "../../../../src/main/claude/transport";
import type { ExitInfo, ProcessTransport } from "../../../../src/main/ports";

// Node stands in for claude.exe: a real process behind the same pipes.
function node(script: string): ProcessTransport {
  return new ChildProcessTransport(
    process.execPath,
    ["-e", script],
    tmpdir(),
    process.env,
  );
}

const nextLine = (transport: ProcessTransport) =>
  new Promise<string>((resolve) => {
    transport.onLine(resolve);
  });
const exit = (transport: ProcessTransport) =>
  new Promise<ExitInfo>((resolve) => {
    transport.onExit(resolve);
  });

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    // Signal 0 throws when there is no such process.
    return false;
  }
}

describe("ChildProcessTransport", () => {
  it("writes lines to stdin and reads lines from stdout", async () => {
    const transport = node("process.stdin.pipe(process.stdout)");
    const line = nextLine(transport);

    transport.write("héllo");

    expect(await line).toBe("héllo");
    await transport.kill();
  });

  it("passes stderr on and reports the exit code", async () => {
    const transport = node("process.stderr.write('bad'); process.exit(3)");
    let stderr = "";
    transport.onStderr((text) => (stderr += text));

    expect(await exit(transport)).toEqual({ code: 3, signal: null });
    expect(stderr).toBe("bad");
  });

  it("reports code and signal as null when the program cannot start", async () => {
    const transport = new ChildProcessTransport(
      "C:\\no\\such\\claude.exe",
      [],
      tmpdir(),
      {},
    );

    expect(await exit(transport)).toEqual({ code: null, signal: null });
    await transport.kill();
  });

  it("ignores a write after the process has gone", async () => {
    const transport = node("");
    await exit(transport);

    expect(() => {
      transport.write("late");
    }).not.toThrow();
  });

  it("kills the whole process tree (S22)", async () => {
    const transport = node(`
      const child = require("node:child_process")
        .spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
      console.log(child.pid);
      setInterval(() => {}, 1000);
    `);
    const grandchild = Number(await nextLine(transport));
    expect(isAlive(grandchild)).toBe(true);

    await transport.kill();

    expect(isAlive(grandchild)).toBe(false);
  });
});

describe("createTransportFactory", () => {
  it("starts the given executable in the chat folder with the built arguments", async () => {
    // Node rejects claude's flags and exits, which shows the arguments reached it.
    const factory = createTransportFactory(process.execPath, process.env);
    const transport = factory({
      cwd: tmpdir(),
      sessionId: "0f8fad5b-d9cb-469f-a165-70867728950e",
      isResume: false,
      mode: "manual",
      model: "default",
      effort: "default",
      addDir: undefined,
    });
    let stderr = "";
    transport.onStderr((text) => (stderr += text));

    const info = await exit(transport);

    expect(info.code).not.toBe(0);
    expect(stderr).toContain("--input-format");
  });
});
