import { CHANNELS, NoRequestSchema } from "../../shared/ipc";
import type { InventoryReader } from "../ports";
import type { Handle } from "./register";

export function registerPluginChannels(
  handle: Handle,
  inventory: InventoryReader,
): void {
  handle(CHANNELS.pluginsList, NoRequestSchema, () => inventory.read());
}
