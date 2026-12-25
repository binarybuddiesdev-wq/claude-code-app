import { execFile } from "node:child_process";
import { z } from "zod";
import { err, ok, type Result } from "../../shared/errors";
import type {
  DiscoverList,
  InstalledList,
  PluginChange,
  Reported,
  Usage,
} from "../../shared/ipc";
import type {
  ClaudeLocator,
  InventoryReader,
  InstalledPlugin,
  PluginAnswers,
  PluginCache,
  PluginIcon,
  Timers,
  Clock,
  TransportFactory,
  Workspace,
} from "../ports";
import { buildEnv } from "./env";
import {
  initializeLine,
  usageLine,
  mcpStatusLine,
  parseAccount,
  parseLine,
} from "./protocol";
import { killTree } from "./transport";

/** Claude Code can take over twenty seconds to answer on a busy PC. */
const TIMEOUT_MS = 90_000;
/** Signing in waits for the person at the browser. */
const LOGIN_TIMEOUT_MS = 300_000;
/** Connectors take a few seconds to connect; they are asked about again meanwhile. */
const RETRY_MS = 2_000;
const RETRIES = 5;
const DISCOVER_LIMIT = 40;
const CHANGEABLE = new Set(["user", "project", "local"]);

const Installed = z.array(
  z.object({
    id: z.string(),
    version: z.string(),
    enabled: z.boolean(),
    scope: z.string(),
    installPath: z.string().optional(),
  }),
);
const Available = z.object({
  available: z.array(
    z.object({
      pluginId: z.string(),
      name: z.string(),
      description: z.string().default(""),
      marketplaceName: z.string(),
      installCount: z.number().default(0),
    }),
  ),
});

/** Undefined for an unexpected shape: said as "cannot be read", not as "none". */
function parsed<T>(output: string, schema: z.ZodType<T>): T | undefined {
  try {
    return schema.parse(JSON.parse(output));
  } catch {
    return undefined;
  }
}

export function parseInstalled(
  output: string,
): readonly InstalledPlugin[] | undefined {
  return parsed(output, Installed)?.map(
    ({ enabled, installPath, ...plugin }) => ({
      ...plugin,
      isEnabled: enabled,
      folder: installPath,
    }),
  );
}

export function parseAvailable(output: string): DiscoverList | undefined {
  return parsed(output, Available)?.available.map((plugin) => ({
    id: plugin.pluginId,
    name: plugin.name,
    source: plugin.marketplaceName,
    description: plugin.description.slice(0, 300),
    installs: plugin.installCount,
  }));
}

function listed(
  plugins: readonly InstalledPlugin[],
  iconOf: PluginIcon,
): Promise<InstalledList> {
  return Promise.all(
    plugins.map(async ({ id, version, isEnabled, scope, folder }) => {
      const [name = id, source = ""] = id.split("@");
      const canChange = CHANGEABLE.has(scope);
      const icon = folder === undefined ? undefined : await iconOf(folder);
      const plugin = { id, name, source, version, isEnabled, canChange };
      return icon === undefined ? plugin : { ...plugin, icon };
    }),
  );
}

function matching(plugins: DiscoverList, query: string): DiscoverList {
  const wanted = query.trim().toLowerCase();
  const has = (text: string) => text.toLowerCase().includes(wanted);
  return plugins
    .filter((plugin) => has(plugin.name) || has(plugin.description))
    .sort((a, b) => b.installs - a.installs)
    .slice(0, DISCOVER_LIMIT);
}

export type RunCommand = (
  executable: string,
  args: readonly string[],
  options: {
    readonly cwd: string;
    readonly signal: AbortSignal;
    readonly timeout: number;
  },
) => Promise<string>;

export function createCommandRunner(
  env: Readonly<Record<string, string | undefined>>,
): RunCommand {
  return (executable, args, { cwd, timeout, signal }) =>
    new Promise((resolve, reject) => {
      const child = execFile(
        executable,
        [...args],
        {
          cwd,
          env: buildEnv(env),
          windowsHide: true,
          // Thousands of plugins can be listed.
          maxBuffer: 64 * 1024 * 1024,
        },
        (error, stdout) => {
          clearTimeout(timer);
          signal.removeEventListener("abort", end);
          if (error === null) resolve(stdout);
          else
            reject(new Error("The command did not finish", { cause: error }));
        },
      );
      // Its git and node children too (S22), which `signal` and `timeout` would leave.
      const end = () => void killTree(child);
      const timer = setTimeout(end, timeout);
      signal.addEventListener("abort", end);
      if (signal.aborted) end();
    });
}

export interface InventoryDependencies {
  readonly locator: ClaudeLocator;
  readonly workspace: Workspace;
  readonly timers: Timers;
  readonly clock: Clock;
  readonly cache: PluginCache;
  readonly factoryFor: (executable: string) => TransportFactory;
  readonly command: RunCommand;
  readonly icon: PluginIcon;
}

export function createInventoryReader(
  deps: InventoryDependencies,
): InventoryReader {
  const quitting = new AbortController();
  /** Ends each running process. */
  const running = new Set<() => Promise<void>>();
  /** Goes up with each change, so nothing asked before it is taken for new. */
  let generation = 0;
  /** A second ask joins the one in progress, unless something changed since. */
  const once = <T>(task: () => Promise<T>) => {
    let current: Promise<T> | undefined;
    let askedAt = 0;
    return (): Promise<T> => {
      if (current !== undefined && askedAt === generation) return current;
      askedAt = generation;
      const mine = task().finally(() => {
        if (current === mine) current = undefined;
      });
      current = mine;
      return mine;
    };
  };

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

  /** One `plugin list` command, read and kept. */
  async function list<T>(
    args: readonly string[],
    read: (output: string) => T | undefined,
    keep: (value: T) => PluginAnswers,
  ): Promise<Result<T>> {
    const at = generation;
    const setup = await deps.cache.setup();
    const output = await run(["plugin", "list", "--json", ...args]);
    if (!output.ok) return output;
    // A change was made meanwhile: what came back may be from before it.
    if (at !== generation) return list(args, read, keep);
    const value = read(output.value);
    if (value === undefined) {
      return err("CHANGE_FAILED", "Claude Code did not list its plugins");
    }
    await deps.cache.write(keep(value), setup);
    return ok(value);
  }

  const askInstalled = once(() =>
    list([], parseInstalled, (installed) => ({ installed })),
  );
  const askAvailable = once(() =>
    list(["--available"], parseAvailable, (available) => ({ available })),
  );

  async function report(): Promise<Result<Reported>> {
    const at = generation;
    const found = await claude();
    if (!found.ok) return found;
    const { path, cwd } = found.value;
    const setup = await deps.cache.setup();
    const reported = await ask(deps, path, cwd, running);
    if (at !== generation) return report();
    if (reported.ok) {
      await deps.cache.write({ reported: reported.value }, setup);
    }
    return reported;
  }
  const askReported = once(report);

  const askUsage = once(async (): Promise<Result<Usage>> => {
    const found = await claude();
    if (!found.ok) return found;
    const { path, cwd } = found.value;
    const usage = await askForUsage(deps, path, cwd, running);
    if (usage.ok) await deps.cache.write({ usage: usage.value });
    return usage;
  });

  /** The arguments of a change, or undefined for an item never listed (S16). */
  async function argumentsFor(change: PluginChange) {
    const cache = await deps.cache.read();
    const { action, id } = change;
    // A name that reads as a flag is refused, wherever it came from.
    if (id.startsWith("-")) return undefined;
    if (change.kind === "connector") {
      const found = cache.reported?.connectors.find((each) => each.name === id);
      const isAllowed =
        found !== undefined && (change.action === "login" || found.canRemove);
      return isAllowed ? ["mcp", action, id] : undefined;
    }
    if (action === "install") {
      return cache.available?.some((each) => each.id === id)
        ? ["plugin", "install", id]
        : undefined;
    }
    const found = cache.installed?.find((each) => each.id === id);
    if (found === undefined || !CHANGEABLE.has(found.scope)) return undefined;
    return ["plugin", action, id, "--scope", found.scope];
  }

  return {
    async installed(isFresh) {
      const kept = isFresh
        ? undefined
        : (await deps.cache.readCurrent()).installed;
      if (kept !== undefined) return ok(await listed(kept, deps.icon));
      const asked = await askInstalled();
      return asked.ok ? ok(await listed(asked.value, deps.icon)) : asked;
    },
    async discover(query, isFresh) {
      const kept = isFresh
        ? undefined
        : (await deps.cache.readCurrent()).available;
      if (kept !== undefined) return ok(matching(kept, query));
      const asked = await askAvailable();
      return asked.ok ? ok(matching(asked.value, query)) : asked;
    },
    async reported(isFresh) {
      const cached = isFresh
        ? undefined
        : (await deps.cache.readCurrent()).reported;
      return cached === undefined ? askReported() : ok(cached);
    },
    async change(change) {
      const args = await argumentsFor(change);
      if (args === undefined) return err("NOT_FOUND", "No such item");
      const isLogin = change.action === "login";
      const done = await run(args, isLogin ? LOGIN_TIMEOUT_MS : TIMEOUT_MS * 4);
      generation += 1;
      return done.ok ? ok(undefined) : done;
    },
    async account() {
      const done = await run(["auth", "status"]);
      if (!done.ok) return done;
      const account = parseAccount(done.value);
      return account === undefined
        ? err("IO_ERROR", "Claude Code did not say who is signed in")
        : ok(account);
    },
    async usage(isFresh) {
      const kept = isFresh ? undefined : (await deps.cache.read()).usage;
      return kept === undefined ? askUsage() : ok(kept);
    },
    async add(addition) {
      const url = new URL(addition.url).href;
      const args =
        addition.kind === "marketplace"
          ? ["plugin", "marketplace", "add", url]
          : ["mcp", "add", "--transport", "http", "--scope", "user"].concat(
              addition.name,
              url,
            );
      const done = await run(args, TIMEOUT_MS * 4);
      generation += 1;
      return done.ok ? ok(undefined) : done;
    },
    async warm() {
      const kept = await deps.cache.readCurrent();
      // One after another, and only what is missing: each takes the PC's time from a chat.
      if (kept.usage === undefined) await askUsage();
      if (kept.installed === undefined) await askInstalled();
      if (kept.reported === undefined) await askReported();
      if (kept.available === undefined) await askAvailable();
    },
    async dispose() {
      quitting.abort();
      await Promise.all([...running].map((end) => end()));
    },
  };
}

/** One process that is sent no message, only asked, then ended. */
function askForUsage(
  deps: InventoryDependencies,
  executable: string,
  cwd: string,
  running: Set<() => Promise<void>>,
): Promise<Result<Usage>> {
  const transport = deps.factoryFor(executable)({
    ...idle(cwd),
    isUsageOnly: true,
  });
  return new Promise((resolve) => {
    let isDone = false;
    const finish = (usage?: Usage) => {
      if (isDone) return;
      isDone = true;
      cancelTimeout();
      running.delete(end);
      void transport.kill();
      resolve(
        usage === undefined
          ? err("IO_ERROR", "Claude Code did not answer")
          : ok(usage),
      );
    };
    const cancelTimeout = deps.timers.after(TIMEOUT_MS, () => {
      finish();
    });
    const end = async () => {
      const gone = transport.kill();
      finish();
      await gone;
    };
    running.add(end);
    transport.onExit(() => {
      finish();
    });
    transport.onLine((line) => {
      const message = parseLine(line);
      if (message.kind !== "usage") return;
      const { plan, limits } = message;
      finish({ plan, limits, asOf: deps.clock.now().toISOString() });
    });
    transport.write(usageLine("usage"));
  });
}

/** A start that is sent no message, so no chat is created. */
function idle(cwd: string) {
  return {
    cwd,
    sessionId: crypto.randomUUID(),
    isResume: false,
    mode: "manual",
    model: "default",
    effort: "default",
    addDir: undefined,
  } as const;
}

/** A process that is sent no message, so no chat is created. */
function ask(
  deps: InventoryDependencies,
  executable: string,
  cwd: string,
  running: Set<() => Promise<void>>,
): Promise<Result<Reported>> {
  const transport = deps.factoryFor(executable)(idle(cwd));
  return new Promise((resolve) => {
    let skills: Reported["skills"] | undefined;
    let connectors: Reported["connectors"] | undefined;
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
