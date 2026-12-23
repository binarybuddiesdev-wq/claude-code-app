import {
  CHANNELS,
  PluginChangeSchema,
  PluginDiscoverRequestSchema,
  ReportedRequestSchema,
} from "../../shared/ipc";
import type { InventoryReader } from "../ports";
import type { Handle } from "./register";

export function registerPluginChannels(
  handle: Handle,
  inventory: InventoryReader,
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
  handle(CHANNELS.pluginsChange, PluginChangeSchema, (change) =>
    inventory.change(change),
  );
}
