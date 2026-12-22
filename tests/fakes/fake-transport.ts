import type {
  ExitInfo,
  ProcessTransport,
  SessionStart,
  TransportFactory,
} from "../../src/main/ports";

/** An in-memory claude.exe: records what was written and lets a test speak as the CLI. */
export class FakeTransport implements ProcessTransport {
  readonly written: string[] = [];
  isKilled = false;
  private readonly lineListeners: ((line: string) => void)[] = [];
  private readonly stderrListeners: ((text: string) => void)[] = [];
  private readonly exitListeners: ((info: ExitInfo) => void)[] = [];

  constructor(readonly start: SessionStart) {}

  write(line: string): void {
    this.written.push(line);
  }

  onLine(listener: (line: string) => void): void {
    this.lineListeners.push(listener);
  }

  onStderr(listener: (text: string) => void): void {
    this.stderrListeners.push(listener);
  }

  onExit(listener: (info: ExitInfo) => void): void {
    this.exitListeners.push(listener);
  }

  kill(): Promise<void> {
    this.isKilled = true;
    this.exit({ code: 1, signal: null });
    return Promise.resolve();
  }

  /** The written lines, parsed. */
  get messages(): unknown[] {
    return this.written.map((line): unknown => JSON.parse(line));
  }

  say(message: unknown): void {
    const line =
      typeof message === "string" ? message : JSON.stringify(message);
    for (const listener of this.lineListeners) listener(line);
  }

  complain(text: string): void {
    for (const listener of this.stderrListeners) listener(text);
  }

  exit(info: ExitInfo): void {
    for (const listener of this.exitListeners) listener(info);
  }
}

export function fakeTransports(): {
  readonly factory: TransportFactory;
  readonly started: FakeTransport[];
} {
  const started: FakeTransport[] = [];
  return {
    started,
    factory: (start) => {
      const transport = new FakeTransport(start);
      started.push(transport);
      return transport;
    },
  };
}
