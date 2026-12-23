import { describe, expect, it } from "vitest";
import {
  createInventoryReader,
  type InventoryDependencies,
  parsePlugins,
} from "../../../../src/main/claude/inventory";
import {
  FakeLocator,
  FakeTimers,
  FakeWorkspace,
} from "../../../fakes/fake-ports";
import { fakeTransports } from "../../../fakes/fake-transport";

const LIST = JSON.stringify([
  { id: "a@b", version: "1", enabled: false, installPath: "C:\\x" },
]);
const reply = (response: unknown) => ({
  type: "control_response",
  response: { subtype: "success", request_id: "x", response },
});
const connectors = (status: string) =>
  reply({
    mcpServers: [{ name: "docs", status, config: { token: "secret" } }],
  });

function setup(
  pluginList: InventoryDependencies["pluginList"] = () => Promise.resolve(LIST),
) {
  const { factory, started } = fakeTransports();
  const timers = new FakeTimers();
  const reader = createInventoryReader({
    locator: new FakeLocator(),
    workspace: new FakeWorkspace(),
    timers,
    factoryFor: () => factory,
    pluginList,
  });
  const cli = async () => {
    await expect.poll(() => started.length).toBe(1);
    const transport = started[0];
    if (transport === undefined) throw new Error("no process");
    return transport;
  };
  return { reader, timers, cli };
}

describe("the installed inventory (F20)", () => {
  it("waits for connectors, keeps names and states only, then stops the process", async () => {
    const { reader, timers, cli } = setup();
    const read = reader.read();
    const process = await cli();

    process.say(reply({ models: [], commands: [{ name: "review" }] }));
    process.say(connectors("pending"));
    timers.advance(2_000);
    process.say(connectors("connected"));

    expect(await read).toEqual({
      ok: true,
      value: {
        plugins: [{ name: "a", source: "b", version: "1", isEnabled: false }],
        connectors: [{ name: "docs", status: "connected" }],
        skills: [{ name: "review", description: "" }],
      },
    });
    expect(process.isKilled).toBe(true);
    expect(process.written.join()).not.toContain('"type":"user"');
  });

  it("gives up on a process that never answers", async () => {
    const { reader, timers, cli } = setup();
    const read = reader.read();
    const process = await cli();

    timers.advance(30_000);

    expect(await read).toMatchObject({ ok: false });
    expect(process.isKilled).toBe(true);
  });

  it("shares one read, and ends it at quit (S22)", async () => {
    let listed: AbortSignal | undefined;
    const { reader, cli } = setup((_executable, _cwd, signal) => {
      listed = signal;
      return Promise.resolve(LIST);
    });
    const first = reader.read();
    const second = reader.read();
    const process = await cli();

    await reader.dispose();

    expect(await second).toBe(await first);
    expect(process.isKilled).toBe(true);
    expect(listed?.aborted).toBe(true);
    expect(await reader.read()).toMatchObject({ ok: false });
  });

  it("does not take unreadable plugin output for none", () => {
    expect(parsePlugins("Error: nope")).toBeUndefined();
    expect(parsePlugins('[{"id":1}]')).toBeUndefined();
  });
});
