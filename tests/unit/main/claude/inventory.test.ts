import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  createInventoryReader,
  parseAvailable,
  parseInstalled,
  createCommandRunner,
  type RunCommand,
} from "../../../../src/main/claude/inventory";
import { createPluginCache } from "../../../../src/main/store/plugin-cache";
import {
  FakeLocator,
  FakeTimers,
  FakeSetupStamp,
  FakeWorkspace,
} from "../../../fakes/fake-ports";
import { fakeTransports } from "../../../fakes/fake-transport";

const installed = (id: string, scope: string) => ({
  id,
  version: "1",
  enabled: true,
  scope,
  installPath: "C:\\x",
});
const LIST = JSON.stringify([
  installed("a@b", "user"),
  installed("org@b", "managed"),
]);
const AVAILABLE = JSON.stringify({
  available: [
    { pluginId: "new@b", name: "new", marketplaceName: "b", installCount: 3 },
    { pluginId: "-x@b", name: "-x", marketplaceName: "b" },
  ],
});
const reply = (response: unknown) => ({
  type: "control_response",
  response: { subtype: "success", request_id: "x", response },
});
const connectors = (status: string) =>
  reply({
    mcpServers: [
      { name: "docs", status, scope: "claudeai", config: { token: "secret" } },
    ],
  });

function setup() {
  const { factory, started } = fakeTransports();
  let begin: () => void = () => undefined;
  const first = new Promise<void>((resolve) => {
    begin = resolve;
  });
  const timers = new FakeTimers();
  const ran: string[] = [];
  const signals: AbortSignal[] = [];
  const command: RunCommand = (_executable, args, { signal }) => {
    ran.push(args.join(" "));
    signals.push(signal);
    return Promise.resolve(args.includes("--available") ? AVAILABLE : LIST);
  };
  const stamp = new FakeSetupStamp();
  const cache = createPluginCache(
    join(mkdtempSync(join(tmpdir(), "plugins-")), "plugin-cache.json"),
    stamp,
  );
  const reader = createInventoryReader({
    locator: new FakeLocator(),
    workspace: new FakeWorkspace(),
    timers,
    clock: { now: () => new Date("2026-12-23T10:00:00Z") },
    cache,
    factoryFor: () => (start) => {
      const transport = factory(start);
      begin();
      return transport;
    },
    command,
    icon: (folder) => Promise.resolve(`data:image/png;base64,${folder}`),
  });
  // Awaited, not polled: the cache file is read first, and a busy disk is slow.
  const cli = async () => {
    await first;
    const transport = started[0];
    if (transport === undefined) throw new Error("no process");
    return transport;
  };
  return { reader, timers, cli, ran, signals, cache, stamp };
}

const change = (action: "disable" | "install", id: string) =>
  ({ kind: "plugin", action, id }) as const;

describe("the installed inventory (F20)", () => {
  it("reads the plan's limits and nothing about the account (F25)", async () => {
    const { reader, cli } = setup();

    const asked = reader.usage(true);
    const transport = await cli();
    // Nothing of the user's is started to answer this.
    expect(transport.start.isUsageOnly).toBe(true);
    transport.say(
      reply({
        subscription_type: "pro",
        account_uuid: "secret",
        rate_limits: {
          limits: [
            {
              group: "session",
              percent: 18,
              resets_at: "2026-12-23T12:00:00Z",
            },
            { group: "weekly", percent: 96, scope: null },
          ],
        },
      }),
    );

    expect(await asked).toEqual({
      ok: true,
      value: {
        plan: "pro",
        asOf: "2026-12-23T10:00:00.000Z",
        limits: [
          {
            kind: "session",
            scope: null,
            percent: 18,
            resetsAt: "2026-12-23T12:00:00Z",
          },
          { kind: "weekly", scope: null, percent: 96, resetsAt: null },
        ],
      },
    });
  });

  it("does not give a list asked before a change for one asked after", async () => {
    const { reader, ran } = setup();
    await reader.installed(false);

    const earlier = reader.installed(true);
    await reader.change(change("disable", "a@b"));
    await Promise.all([earlier, reader.installed(true)]);

    const lists = ran.filter((each) => each === "plugin list --json");
    expect(lists.length).toBeGreaterThanOrEqual(3);
  });

  it("ends a command that outlives its time (S22)", async () => {
    const command = createCommandRunner(process.env);
    const signal = new AbortController().signal;

    const ran = command(process.execPath, ["-e", "setInterval(() => {}, 99)"], {
      cwd: process.cwd(),
      timeout: 500,
      signal,
    });

    await expect(ran).rejects.toThrow();
  });

  it("adds by https address, each part its own argument (S16)", async () => {
    const { reader, ran } = setup();

    await reader.add({ kind: "marketplace", url: "https://example.com/m.git" });
    await reader.add({
      kind: "connector",
      name: "docs",
      url: "https://example.com/mcp",
    });

    expect(ran).toEqual([
      "plugin marketplace add https://example.com/m.git",
      "mcp add --transport http --scope user docs https://example.com/mcp",
    ]);
  });

  it("lists once, then answers from what it kept", async () => {
    const { reader, ran } = setup();

    await reader.discover("", false);
    const again = await reader.discover("new", false);

    expect(ran).toEqual(["plugin list --json --available"]);
    expect(again).toMatchObject({
      ok: true,
      value: [{ id: "new@b", installs: 3 }],
    });
  });

  it("asks ahead only for what was never kept", async () => {
    const { reader, ran, cache } = setup();
    await cache.write({
      usage: { plan: null, limits: [], asOf: "2026-01-01T00:00:00.000Z" },
      reported: { skills: [], connectors: [] },
      installed: [],
    });

    await reader.warm();

    expect(ran).toEqual(["plugin list --json --available"]);
  });

  it("changes only what it listed, with its own scope (S16)", async () => {
    const { reader, ran } = setup();
    await reader.installed(false);
    await reader.discover("", false);

    expect(await reader.change(change("disable", "a@b"))).toEqual({
      ok: true,
      value: undefined,
    });
    expect(ran.at(-1)).toBe("plugin disable a@b --scope user");
    for (const refused of [
      change("disable", "unknown@b"),
      change("disable", "org@b"),
      change("install", "-x@b"),
      change("install", "a@b"),
    ]) {
      expect(await reader.change(refused)).toMatchObject({ ok: false });
    }
    expect(ran).toHaveLength(3);
  });

  it("waits for connectors, keeps names and states only", async () => {
    const { reader, timers, cli } = setup();
    const read = reader.reported(false);
    const process = await cli();

    process.say(reply({ models: [], commands: [{ name: "review" }] }));
    process.say(connectors("pending"));
    timers.advance(2_000);
    process.say(connectors("needs-auth"));

    expect(await read).toEqual({
      ok: true,
      value: {
        connectors: [{ name: "docs", status: "needs-auth", canRemove: false }],
        skills: [{ name: "review", description: "" }],
      },
    });
    expect(process.isKilled).toBe(true);
    expect(process.written.join()).not.toContain('"type":"user"');
    expect(
      await reader.change({ kind: "connector", action: "remove", id: "docs" }),
    ).toMatchObject({ ok: false });
  });

  it("ends what is running at quit and starts nothing after (S22)", async () => {
    const { reader, cli, signals, ran } = setup();
    await reader.installed(false);
    const read = reader.reported(true);
    const process = await cli();

    await reader.dispose();

    expect(await read).toMatchObject({ ok: false });
    expect(process.isKilled).toBe(true);
    expect(signals[0]?.aborted).toBe(true);
    expect(await reader.installed(true)).toMatchObject({ ok: false });
    expect(ran).toHaveLength(1);
  });

  it("does not take unreadable plugin output for none", () => {
    expect(parseInstalled("Error: nope")).toBeUndefined();
    expect(parseAvailable("[]")).toBeUndefined();
  });
});

describe("lists kept under another setup (02 §3)", () => {
  it("counts an answer as the setup it was asked under", async () => {
    const { reader, ran, stamp, cache } = setup();
    const real = cache.write.bind(cache);
    // Changed after Claude Code was asked, before the answer was kept.
    vi.spyOn(cache, "write").mockImplementation((part, under) => {
      stamp.value = "2";
      return real(part, under);
    });

    await reader.installed(true);
    await reader.installed(false);

    expect(ran).toHaveLength(2);
  });

  it("are asked for again instead of naming what is gone", async () => {
    const { reader, ran, stamp } = setup();
    await reader.installed(false);
    await reader.installed(false);
    expect(ran).toHaveLength(1);

    stamp.value = "2";
    await reader.installed(false);

    expect(ran).toHaveLength(2);
  });

  it("can still be changed from, as long as they are the ones shown", async () => {
    const { reader, stamp } = setup();
    await reader.installed(false);

    stamp.value = "2";

    expect(await reader.change(change("disable", "a@b"))).toMatchObject({
      ok: true,
    });
  });
});
