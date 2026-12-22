import type { LogFields, Logger } from "../ports";

/** The part of the console the logger writes to; `console` itself satisfies it. */
export type LogOutput = Readonly<
  Record<"debug" | "info" | "warn" | "error", (line: string) => void>
>;

type Level = keyof LogOutput;

/** Writes each entry as one JSON line. The only module allowed to touch the console. */
export class ConsoleLogger implements Logger {
  constructor(private readonly output: LogOutput) {}

  debug(event: string, fields?: LogFields): void {
    this.write("debug", event, fields);
  }

  info(event: string, fields?: LogFields): void {
    this.write("info", event, fields);
  }

  warn(event: string, fields?: LogFields): void {
    this.write("warn", event, fields);
  }

  error(event: string, fields?: LogFields): void {
    this.write("error", event, fields);
  }

  private write(level: Level, event: string, fields?: LogFields): void {
    this.output[level](JSON.stringify({ ...fields, level, event }));
  }
}
