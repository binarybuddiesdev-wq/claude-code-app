import { z } from "zod";
import { AppErrorCodeSchema, err, type Result } from "../../shared/errors";
import { REPEATS } from "../../shared/ipc";
import type { ScheduleStore, StoredTask } from "../ports";
import { createQueue } from "./in-turn";
import { readJson, writeJson } from "./json-file";

const TasksSchema = z.array(
  z.object({
    taskId: z.uuid(),
    name: z.string(),
    prompt: z.string(),
    folderId: z.uuid().nullable(),
    every: z.enum(REPEATS),
    time: z.string(),
    weekday: z.number(),
    isOn: z.boolean(),
    nextRunAt: z.string(),
    lastRunAt: z.string().nullable(),
    lastError: AppErrorCodeSchema.nullable(),
    lastChatId: z.uuid().nullable(),
  }),
);
type Tasks = readonly StoredTask[];

/** `schedules.json` (02). */
export class FileScheduleStore implements ScheduleStore {
  private readonly inTurn = createQueue();

  constructor(private readonly file: string) {}

  list(): Promise<Result<Tasks>> {
    return this.inTurn(() => this.read());
  }

  put(task: StoredTask): Promise<Result<void>> {
    return this.inTurn(async () => {
      const all = await this.read();
      if (!all.ok) return all;
      const at = all.value.findIndex((each) => each.taskId === task.taskId);
      return writeJson(
        this.file,
        at === -1 ? [...all.value, task] : all.value.with(at, task),
      );
    });
  }

  update(
    taskId: string,
    change: (task: StoredTask) => StoredTask,
  ): Promise<Result<void>> {
    return this.inTurn(async () => {
      const all = await this.read();
      if (!all.ok) return all;
      return writeJson(
        this.file,
        all.value.map((task) => (task.taskId === taskId ? change(task) : task)),
      );
    });
  }

  remove(taskId: string): Promise<Result<void>> {
    return this.inTurn(async () => {
      const all = await this.read();
      if (!all.ok) return all;
      const others = all.value.filter((task) => task.taskId !== taskId);
      return others.length === all.value.length
        ? err("NOT_FOUND", "No such task")
        : writeJson(this.file, others);
    });
  }

  private read(): Promise<Result<Tasks>> {
    return readJson(this.file, TasksSchema, []);
  }
}
