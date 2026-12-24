import { describe, expect, it, vi } from "vitest";
import { registerPluginChannels } from "../../../../src/main/ipc/plugins";
import type { InventoryReader } from "../../../../src/main/ports";
import { ok } from "../../../../src/shared/errors";
import { CHANNELS, PluginAddSchema } from "../../../../src/shared/ipc";
import { FakeDialogs } from "../../../fakes/fake-ports";

const marketplace = (url: string) => ({ kind: "marketplace", url });
const connector = (name: string) =>
  ({ kind: "connector", name, url: "https://example.com" }) as const;

async function add(isConfirmed: boolean) {
  const dialogs = new FakeDialogs();
  dialogs.isConfirmed = isConfirmed;
  const added = vi.fn(() => Promise.resolve(ok(undefined)));
  let handler: ((input: unknown) => unknown) | undefined;
  const unused = () => Promise.reject(new Error("not used"));
  const inventory: InventoryReader = {
    installed: unused,
    discover: unused,
    reported: unused,
    change: unused,
    warm: unused,
    account: () => Promise.reject(new Error("unused")),
    usage: unused,
    dispose: unused,
    add: added,
  };
  registerPluginChannels(
    (channel, schema, handle) => {
      if (channel !== CHANNELS.pluginsAdd) return;
      handler = (input) => handle(schema.parse(input));
    },
    inventory,
    dialogs,
    () => Promise.resolve(),
  );
  const answer = await handler?.(connector("docs"));
  return { answer, added, dialogs };
}

describe("adding a connector or marketplace (S16)", () => {
  it("adds nothing unless the user confirms", async () => {
    const { answer, added, dialogs } = await add(false);

    expect(answer).toEqual(ok(false));
    expect(added).not.toHaveBeenCalled();
    expect(dialogs.asked[0]).toContain("https://example.com/");
  });

  it("adds what was confirmed", async () => {
    const { answer, added } = await add(true);

    expect(answer).toEqual(ok(true));
    expect(added).toHaveBeenCalledWith(connector("docs"));
  });

  it.each([
    "http://example.com",
    "file:///C:/x",
    "npx some-server",
    "--config=x",
    "https://user:pass@example.com",
    "https://example.com/a b",
    "https://example.com/?k=${GITHUB_TOKEN}",
    "https://example.com/#${HOME:-x}",
    // Decoded into the host when the address is normalised.
    "https://%24%7BGITHUB_TOKEN%7D.example.com",
    "https://\uff04\uff5bGITHUB_TOKEN\uff5d.example.com",
  ])("refuses the address %s", (url) => {
    expect(PluginAddSchema.safeParse(marketplace(url)).success).toBe(false);
  });

  it.each([
    "https://example.com:8443/mcp?x=1",
    "https://xn--nxasmq6b.example",
    "https://[::1]/mcp",
  ])("takes the address %s", (url) => {
    expect(PluginAddSchema.safeParse(marketplace(url)).success).toBe(true);
  });

  it.each(["-x", "a b", "", "a;b"])("refuses the name %j", (name) => {
    expect(PluginAddSchema.safeParse(connector(name)).success).toBe(false);
  });
});

async function change(action: "install" | "update", isConfirmed: boolean) {
  const dialogs = new FakeDialogs();
  dialogs.isConfirmed = isConfirmed;
  const changed = vi.fn(() => Promise.resolve(ok(undefined)));
  let handler: ((input: unknown) => unknown) | undefined;
  const unused = () => Promise.reject(new Error("not used"));
  const inventory: InventoryReader = {
    installed: unused,
    discover: unused,
    reported: unused,
    change: changed,
    warm: unused,
    account: () => Promise.reject(new Error("unused")),
    usage: unused,
    dispose: unused,
    add: unused,
  };
  registerPluginChannels(
    (channel, schema, handle) => {
      if (channel !== CHANNELS.pluginsChange) return;
      handler = (input) => handle(schema.parse(input));
    },
    inventory,
    dialogs,
    () => Promise.resolve(),
  );
  await handler?.({ kind: "plugin", action, id: "other@market" });
  return { changed, dialogs };
}

describe("installing a plugin (S16)", () => {
  it("installs nothing unless the user confirms in main", async () => {
    const { changed, dialogs } = await change("install", false);

    expect(changed).not.toHaveBeenCalled();
    expect(dialogs.asked[0]).toContain("other@market");
  });

  it("installs what was confirmed", async () => {
    const { changed } = await change("install", true);

    expect(changed).toHaveBeenCalledOnce();
  });

  it("asks nothing for other changes", async () => {
    const { changed, dialogs } = await change("update", false);

    expect(changed).toHaveBeenCalledOnce();
    expect(dialogs.asked).toHaveLength(0);
  });
});
