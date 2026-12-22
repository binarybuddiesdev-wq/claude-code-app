/** Values a log entry may carry: event names, IDs, timings and error codes, never chat content (S39). */
export type LogFields = Readonly<
  Record<string, string | number | boolean | null>
>;

/** Structured logging. Implementations write one entry per call and never throw. */
export interface Logger {
  debug(event: string, fields?: LogFields): void;
  info(event: string, fields?: LogFields): void;
  warn(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
}
