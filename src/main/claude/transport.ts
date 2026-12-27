import { execFile, spawn, type ChildProcess } from "node:child_process";
import { join } from "node:path";
import { StringDecoder } from "node:string_decoder";
import type { ExitInfo, ProcessTransport, TransportFactory } from "../ports";
import { buildArgs } from "./args";
import { buildEnv } from "./env";
import { createLineReader } from "./line-reader";

type Env = Readonly<Record<string, string | undefined>>;

/** A child process behind the transport port (S18, S21, S22). */
export class ChildProcessTransport implements ProcessTransport {
  private readonly child;
  private readonly gone: Promise<ExitInfo>;

  constructor(
    executable: string,
    args: readonly string[],
    cwd: string,
    env: Env,
  ) {
    this.child = spawn(executable, args, {
      cwd,
      env: { ...env },
      shell: false,
      windowsHide: true,
      stdio: "pipe",
    });
    // A start failure has no process id; `close` still follows and reports it.
    this.child.on("error", () => undefined);
    // Writing to a process that has just exited fails here; `close` reports the exit.
    this.child.stdin.on("error", () => undefined);
    this.gone = new Promise((resolve) => {
      this.child.on("close", (code, signal) => {
        const hasStarted = this.child.pid !== undefined;
        resolve(hasStarted ? { code, signal } : { code: null, signal: null });
      });
    });
  }

  /** For callers that must check the process is gone; undefined if it never started. */
  get pid(): number | undefined {
    return this.child.pid;
  }

  write(line: string): void {
    // Node queues writes to the pipe in call order (03 §3).
    if (this.child.stdin.writable) this.child.stdin.write(`${line}\n`);
  }

  onLine(listener: (line: string) => void): void {
    this.child.stdout.on("data", createLineReader(listener));
  }

  onStderr(listener: (text: string) => void): void {
    const decoder = new StringDecoder("utf8");
    this.child.stderr.on("data", (chunk: Buffer) => {
      listener(decoder.write(chunk));
    });
  }

  onExit(listener: (info: ExitInfo) => void): void {
    void this.gone.then(listener);
  }

  async kill(): Promise<void> {
    const isRunning =
      this.child.exitCode === null && this.child.signalCode === null;
    if (isRunning) await killTree(this.child);
    await this.gone;
  }
}

/** Windows has no process groups to signal, so `taskkill /T` walks the tree. */
export function killTree(child: ChildProcess): Promise<void> {
  const { pid } = child;
  if (pid === undefined) return Promise.resolve();
  const taskkill = join(
    process.env["SystemRoot"] ?? "C:\\Windows",
    "System32",
    "taskkill.exe",
  );
  return new Promise((resolve) => {
    execFile(
      taskkill,
      ["/PID", String(pid), "/T", "/F"],
      { windowsHide: true },
      (error) => {
        // taskkill fails when the process has just exited; ending it directly is then harmless.
        if (error !== null) child.kill();
        resolve();
      },
    );
  });
}

export function createTransportFactory(
  executable: string,
  env: Env,
): TransportFactory {
  return (start) =>
    new ChildProcessTransport(
      executable,
      buildArgs(start),
      start.cwd,
      buildEnv(
        env,
        start.isMemoryOff,
        start.isIncognito !== true && start.isUsageOnly !== true,
      ),
    );
}
