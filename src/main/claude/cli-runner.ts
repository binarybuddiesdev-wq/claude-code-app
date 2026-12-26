import { err, ok, type Result } from "../../shared/errors";
import type { ClaudeLocator, Workspace } from "../ports";
import type { RunCommand } from "./inventory";

/** Claude Code can take over twenty seconds to answer on a busy PC. */
export const TIMEOUT_MS = 90_000;

/** Runs `claude` commands that are no chat, and ends them when the app quits (S22). */
export function createCliRunner(deps: {
  readonly locator: ClaudeLocator;
  readonly workspace: Workspace;
  readonly command: RunCommand;
}) {
  const quitting = new AbortController();
  /** Ends each running process. */
  const running = new Set<() => Promise<void>>();

  /** The app's own folder, which needs no trust prompt (S29). */
  async function claude(): Promise<Result<{ cwd: string; path: string }>> {
    const cwd = await deps.workspace.ensure();
    if (!cwd.ok) return cwd;
    const found = await deps.locator.locate(cwd.value);
    if (!found.ok) return found;
    return quitting.signal.aborted
      ? err("IO_ERROR", "The app is closing")
      : ok({ cwd: cwd.value, path: found.value.path });
  }

  async function run(
    args: readonly string[],
    timeout = TIMEOUT_MS,
  ): Promise<Result<string>> {
    const found = await claude();
    if (!found.ok) return found;
    const { cwd, path } = found.value;
    const options = { cwd, timeout, signal: quitting.signal };
    const ran = deps.command(path, args, options);
    // So that quitting waits until the process is gone.
    const gone = () =>
      ran.then(
        () => undefined,
        () => undefined,
      );
    running.add(gone);
    try {
      return ok(await ran);
    } catch {
      return err("CHANGE_FAILED", "Claude Code refused or did not finish");
    } finally {
      running.delete(gone);
    }
  }

  return {
    claude,
    run,
    running,
    quitting,
    async dispose(): Promise<void> {
      quitting.abort();
      await Promise.all([...running].map((end) => end()));
    },
  };
}
