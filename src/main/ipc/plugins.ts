import {
  CHANNELS,
  NoRequestSchema,
  PluginAddSchema,
  PluginChangeSchema,
  PluginDiscoverRequestSchema,
  ReportedRequestSchema,
} from "../../shared/ipc";
import { ok } from "../../shared/errors";
import type { Dialogs, InventoryReader } from "../ports";
import type { Handle } from "./register";

export function registerPluginChannels(
  handle: Handle,
  inventory: InventoryReader,
  dialogs: Pick<Dialogs, "confirm">,
  /** A process already started still has the old ones. */
  onChanged: () => Promise<void>,
): void {
  handle(CHANNELS.pluginsList, ReportedRequestSchema, ({ isFresh }) =>
    inventory.installed(isFresh),
  );
  handle(CHANNELS.pluginsDiscover, PluginDiscoverRequestSchema, (request) =>
    inventory.discover(request.query, request.isFresh),
  );
  handle(CHANNELS.pluginsReported, ReportedRequestSchema, ({ isFresh }) =>
    inventory.reported(isFresh),
  );
  // Installing brings in code that runs on this PC, so it is asked here too (S16).
  handle(CHANNELS.pluginsChange, PluginChangeSchema, async (change) => {
    if (change.action === "install") {
      const isConfirmed = await dialogs.confirm({
        message: "Install this plugin?",
        detail: `${change.id}\n\nIt can add commands, hooks and servers that run code on this PC. Install it only if you trust where it comes from.`,
        action: "Install plugin",
      });
      if (!isConfirmed) return ok(undefined);
    }
    const changed = await inventory.change(change);
    await onChanged();
    return changed;
  });
  handle(CHANNELS.accountGet, NoRequestSchema, () => inventory.account());
  handle(CHANNELS.usageGet, ReportedRequestSchema, ({ isFresh }) =>
    inventory.usage(isFresh),
  );
  // Asked here, in a native dialog, so no page script can answer for the user (S16).
  handle(CHANNELS.pluginsAdd, PluginAddSchema, async (addition) => {
    const url = new URL(addition.url).href;
    const isConfirmed = await dialogs.confirm(
      addition.kind === "connector"
        ? {
            message: `Add the connector "${addition.name}"?`,
            detail: `${url}\n\nClaude can send data to this address and act on what it returns. Add it only if you trust it.`,
            action: "Add connector",
          }
        : {
            message: "Add this plugin marketplace?",
            detail: `${url}\n\nIts plugins can run code on this PC once you install them. Add it only if you trust it.`,
            action: "Add marketplace",
          },
    );
    if (!isConfirmed) return ok(false);
    const added = await inventory.add(addition);
    await onChanged();
    return added.ok ? ok(true) : added;
  });
}
