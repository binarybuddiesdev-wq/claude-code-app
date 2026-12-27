import { err, ok, type Result } from "../../shared/errors";

type Files = Result<readonly string[]>;

/** The rewinds one process was asked for and has not answered yet (F49). */
export class RewindRequests {
  private readonly waiting = new Map<string, (done: Files) => void>();

  get isWaiting(): boolean {
    return this.waiting.size > 0;
  }

  asked(requestId: string): Promise<Files> {
    return new Promise((resolve) => this.waiting.set(requestId, resolve));
  }

  answered(requestId: string, files: readonly string[], error?: string): void {
    const resolve = this.waiting.get(requestId);
    this.waiting.delete(requestId);
    resolve?.(error === undefined ? ok(files) : err("IO_ERROR", error));
  }

  /** The process has ended: nothing more will come. */
  finish(): void {
    for (const id of [...this.waiting.keys()]) {
      this.answered(id, [], "Claude Code ended before it answered");
    }
  }
}
