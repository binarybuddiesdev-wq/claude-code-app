import type { InvokeRegistrar } from "../../src/main/ipc/register";

/**
 * Answers every request late, as a slow PC does, so that a test which acts before the
 * app is ready fails here and not only in CI. End-to-end build only.
 */
export function slowIpc<Event>(
  ipc: InvokeRegistrar<Event>,
  delayMs: number,
): InvokeRegistrar<Event> {
  if (!(delayMs > 0)) return ipc;
  return {
    handle: (channel, listener) => {
      ipc.handle(channel, async (event, payload) => {
        await new Promise((done) => setTimeout(done, delayMs));
        return listener(event, payload);
      });
    },
  };
}
