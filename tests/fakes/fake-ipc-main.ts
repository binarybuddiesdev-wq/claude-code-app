import type { InvokeRegistrar } from "../../src/main/ipc/register";

type Listener<Event> = (event: Event, payload: unknown) => Promise<unknown>;

/** Stands in for Electron's ipcMain: records handlers and lets a test invoke them. */
export class FakeIpcMain<Event> implements InvokeRegistrar<Event> {
  private readonly listeners = new Map<string, Listener<Event>>();

  handle(channel: string, listener: Listener<Event>): void {
    if (this.listeners.has(channel)) {
      // Electron throws on a second handler for one channel; the fake keeps that contract.
      throw new Error(
        `Attempted to register a second handler for '${channel}'`,
      );
    }
    this.listeners.set(channel, listener);
  }

  channels(): string[] {
    return [...this.listeners.keys()];
  }

  async invoke(
    channel: string,
    event: Event,
    payload: unknown,
  ): Promise<unknown> {
    const listener = this.listeners.get(channel);
    if (listener === undefined) {
      throw new Error(`No handler registered for '${channel}'`);
    }
    return listener(event, payload);
  }
}
