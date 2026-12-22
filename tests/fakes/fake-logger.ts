import type { LogFields, Logger } from "../../src/main/ports";

export type LogEntry = {
  readonly level: "debug" | "info" | "warn" | "error";
  readonly event: string;
  readonly fields: LogFields | undefined;
};

/** In-memory Logger that records every entry for assertions. */
export class FakeLogger implements Logger {
  readonly entries: LogEntry[] = [];

  debug(event: string, fields?: LogFields): void {
    this.entries.push({ level: "debug", event, fields });
  }

  info(event: string, fields?: LogFields): void {
    this.entries.push({ level: "info", event, fields });
  }

  warn(event: string, fields?: LogFields): void {
    this.entries.push({ level: "warn", event, fields });
  }

  error(event: string, fields?: LogFields): void {
    this.entries.push({ level: "error", event, fields });
  }
}
