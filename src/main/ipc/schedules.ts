import {
  CHANNELS,
  NoRequestSchema,
  ScheduleIdRequestSchema,
  ScheduleSaveRequestSchema,
} from "../../shared/ipc";
import type { ScheduleService } from "../services/schedule-service";
import type { Handle } from "./register";

export function registerScheduleChannels(
  handle: Handle,
  schedules: ScheduleService,
): void {
  handle(CHANNELS.schedulesList, NoRequestSchema, () => schedules.list());
  handle(CHANNELS.schedulesSave, ScheduleSaveRequestSchema, (draft) =>
    schedules.save(draft),
  );
  handle(CHANNELS.schedulesDelete, ScheduleIdRequestSchema, ({ taskId }) =>
    schedules.delete(taskId),
  );
  handle(CHANNELS.schedulesRun, ScheduleIdRequestSchema, ({ taskId }) =>
    schedules.run(taskId),
  );
}
