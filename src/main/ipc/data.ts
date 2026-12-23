import { CHANNELS, NoRequestSchema } from "../../shared/ipc";
import type { DataService } from "../services/data-service";
import type { Handle } from "./register";

export function registerDataChannels(handle: Handle, data: DataService): void {
  handle(CHANNELS.dataExport, NoRequestSchema, () => data.export());
  handle(CHANNELS.dataSize, NoRequestSchema, () => data.size());
}
