import { err, ok, type Result } from "../../shared/errors";
import type { Reported } from "../../shared/ipc";

type Connectors = Reported["connectors"];

const ENDED = "Claude Code ended before it answered";

/** What one process was asked about its connectors and has not answered yet. */
export class ConnectorRequests {
  private readonly listing = new Map<
    string,
    (connectors: Connectors) => void
  >();
  private readonly switching = new Map<string, (done: Result<void>) => void>();

  list(requestId: string): Promise<Connectors> {
    return new Promise((resolve) => this.listing.set(requestId, resolve));
  }

  switched(requestId: string): Promise<Result<void>> {
    return new Promise((resolve) => this.switching.set(requestId, resolve));
  }

  listed(requestId: string, connectors: Connectors): void {
    this.listing.get(requestId)?.(connectors);
    this.listing.delete(requestId);
  }

  answered(requestId: string, error?: string): void {
    const resolve = this.switching.get(requestId);
    this.switching.delete(requestId);
    resolve?.(error === undefined ? ok(undefined) : err("IO_ERROR", error));
  }

  /** The process has ended: nothing more will come. */
  finish(): void {
    for (const id of [...this.listing.keys()]) this.listed(id, []);
    for (const id of [...this.switching.keys()]) this.answered(id, ENDED);
  }
}
