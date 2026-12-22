import type { z } from "zod";
import { err, type Result } from "../../shared/errors";
import type { Logger } from "../ports";

/** The part of Electron's `ipcMain` this helper needs. */
export interface InvokeRegistrar<Event> {
  handle(
    channel: string,
    listener: (event: Event, payload: unknown) => Promise<unknown>,
  ): void;
}

export interface HandleDependencies<Event> {
  readonly ipc: InvokeRegistrar<Event>;
  /** True only for the app's own main frame (S15); built by the composition root. */
  readonly isTrustedSender: (event: Event) => boolean;
  readonly logger: Logger;
}

export type Handle = <Schema extends z.ZodType, T>(
  channel: string,
  schema: Schema,
  handler: (payload: z.output<Schema>) => Promise<Result<T>>,
) => void;

/**
 * Builds the one `handle` helper every IPC channel registers through: it checks the
 * sender, validates the payload, and makes sure nothing crosses IPC as an exception.
 */
export function createHandle<Event>(deps: HandleDependencies<Event>): Handle {
  const { ipc, isTrustedSender, logger } = deps;

  return (channel, schema, handler) => {
    ipc.handle(channel, async (event, payload) => {
      if (!isTrustedSender(event)) {
        logger.warn("ipc.untrusted_sender", { channel });
        return err("UNTRUSTED_SENDER", "Request from an untrusted sender");
      }
      const parsed = schema.safeParse(payload);
      if (!parsed.success) {
        logger.warn("ipc.invalid_payload", { channel });
        return err("INVALID_REQUEST", "Invalid request payload");
      }
      try {
        return await handler(parsed.data);
      } catch (error: unknown) {
        // A thrown error is a bug (07 §6). Only its name is logged: messages may hold chat content (S39).
        logger.error("ipc.handler_failed", {
          channel,
          errorName: error instanceof Error ? error.name : typeof error,
        });
        return err("INTERNAL", "Unexpected error");
      }
    });
  };
}
