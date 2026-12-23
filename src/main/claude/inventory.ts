import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";
import { err, ok, type Result } from "../../shared/errors";
import type { Inventory } from "../../shared/ipc";
import type {
  ClaudeLocator,
  InventoryReader,
  Timers,
  TransportFactory,
  Workspace,
} from "../ports";
import { buildEnv } from "./env";
import { initializeLine, mcpStatusLine, parseLine } from "./protocol";

const TIMEOUT_MS = 30_000;
/** Connectors take a few seconds to connect; they are asked about again meanwhile. */
const RETRY_MS = 2_000;
const RETRIES = 5;

const Plugins = z.array(
  z.object({ id: z.string(), version: z.string(), enabled: z.boolean() }),
);

export function parsePlugins(output: string): Inventory["plugins"] | undefined {
  try {
    return Plugins.parse(JSON.parse(output)).map((plugin) => {
      const [name = plugin.id, source = ""] = plugin.id.split("@");
      return {
        name,
        source,
        version: plugin.version,
        isEnabled: plugin.enabled,
      };
    });
  } catch {
    // Not the shape expected: said as "cannot be read", not as "none".
    return undefined;
  }
}

export async function runPluginList(
  executable: string,
  cwd: string,
  env: Readonly<Record<string, string | undefined>>,
  signal: AbortSignal,
): Promise<string> {
  const { stdout } = await promisify(execFile)(
    executable,
    ["plugin", "list", "--json"],
    {
      cwd,
      env: buildEnv(env),
      timeout: TIMEOUT_MS,
      signal,
      windowsHide: true,
      maxBuffer: 4 * 1024 * 1024,
    },
  );
  return stdout;
}

export interface InventoryDependencies {
  readonly locator: ClaudeLocator;
  readonly workspace: Workspace;
  readonly timers: Timers;
  readonly factoryFor: (executable: string) => TransportFactory;
  readonly pluginList: (
    executable: string,
    cwd: string,
    signal: AbortSignal,
  ) => Promise<string>;
}

export function createInventoryReader(
  deps: InventoryDependencies,
): InventoryReader {
  const quitting = new AbortController();
  /** Ends each running process; a second Refresh joins the read in progress. */
  const running = new Set<() => Promise<void>>();
  let current: ReturnType<InventoryReader["read"]> | undefined;

  async function read(): ReturnType<InventoryReader["read"]> {
    // The app's own folder, which needs no trust prompt (S29).
    const cwd = await deps.workspace.ensure();
    if (!cwd.ok) return cwd;
    const found = await deps.locator.locate(cwd.value);
    if (!found.ok) return found;
    if (quitting.signal.aborted) return err("IO_ERROR", "The app is closing");
    const { path } = found.value;
    const [output, reported] = await Promise.all([
      deps.pluginList(path, cwd.value, quitting.signal).catch(() => ""),
      ask(deps, path, cwd.value, running),
    ]);
    const plugins = parsePlugins(output);
    if (plugins === undefined || !reported.ok) {
      return err("IO_ERROR", "Claude Code did not say what is installed");
    }
    return ok({ plugins, ...reported.value });
  }

  return {
    read() {
      current ??= read().finally(() => {
        current = undefined;
      });
      return current;
    },
    async dispose() {
      quitting.abort();
      await Promise.all([...running].map((end) => end()));
    },
  };
}

type Reported = Pick<Inventory, "connectors" | "skills">;

/** A process that is sent no message, so no chat is created. */
function ask(
  deps: InventoryDependencies,
  executable: string,
  cwd: string,
  running: Set<() => Promise<void>>,
): Promise<Result<Reported>> {
  const transport = deps.factoryFor(executable)({
    cwd,
    sessionId: crypto.randomUUID(),
    isResume: false,
    mode: "manual",
    model: "default",
    effort: "default",
    addDir: undefined,
  });
  return new Promise((resolve) => {
    let skills: Inventory["skills"] | undefined;
    let connectors: Inventory["connectors"] | undefined;
    let tries = 0;
    let requests = 0;
    let cancelRetry: () => void = () => undefined;
    let isDone = false;
    const askConnectors = () => {
      transport.write(mcpStatusLine(`inventory-${String(++requests)}`));
    };
    const finish = () => {
      if (isDone) return;
      isDone = true;
      cancelTimeout();
      cancelRetry();
      running.delete(end);
      void transport.kill();
      resolve(
        skills === undefined && connectors === undefined
          ? err("IO_ERROR", "Claude Code did not answer")
          : ok({ skills: skills ?? [], connectors: connectors ?? [] }),
      );
    };
    const cancelTimeout = deps.timers.after(TIMEOUT_MS, finish);
    const end = async () => {
      const gone = transport.kill();
      finish();
      await gone;
    };
    running.add(end);
    transport.onExit(finish);
    transport.onLine((line) => {
      const message = parseLine(line);
      if (message.kind === "models") {
        skills = message.skills ?? [];
        askConnectors();
      }
      if (message.kind !== "connectors") return;
      connectors = message.connectors;
      const isWaiting = connectors.some((each) => each.status === "pending");
      if (!isWaiting || ++tries > RETRIES) finish();
      else cancelRetry = deps.timers.after(RETRY_MS, askConnectors);
    });
    transport.write(initializeLine("inventory-init"));
  });
}
