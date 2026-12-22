import { CHANNELS, NoRequestSchema } from "../../shared/ipc";
import type { HealthService } from "../services/health-service";
import type { Handle } from "./register";

export function registerHealthChannels(
  handle: Handle,
  health: HealthService,
): void {
  handle(CHANNELS.healthCheck, NoRequestSchema, () => health.check());
}
