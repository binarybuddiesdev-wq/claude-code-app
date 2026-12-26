import type { InvokeRegistrar } from "../../src/main/ipc/register";

/**
 * Answers every request late, as a slow PC does, so that a test which acts before the
 * app is ready fails here and not only in CI. The request itself is taken at once, as
 * Electron takes it: one sent just before a page reload is still carried out.
 * End-to-end build only.
 */
export function slowIpc<Event>(
  ipc: InvokeRegistrar<Event>,
  delayMs: number,
): InvokeRegistrar<Event> {
  if (!(delayMs > 0)) return ipc;
  return {
    handle: (channel, listener) => {
      ipc.handle(channel, async (event, payload) => {
        const answer = await listener(event, payload);
        await new Promise((done) => setTimeout(done, delayMs));
        return answer;
      });
    },
  };
}
