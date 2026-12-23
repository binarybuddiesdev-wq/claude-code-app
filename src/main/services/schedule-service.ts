import { err, ok, type Result } from "../../shared/errors";
import type { ScheduleDraft, ScheduledTask } from "../../shared/ipc";
import type {
  Clock,
  FolderStore,
  ScheduleStore,
  StoredTask,
  Timers,
} from "../ports";
import { nextRun } from "./next-run";

const LOOK_MS = 30_000;

/** How a task's message is sent: ChatService. */
export interface ChatRunner {
  isBusy(chatId: string): boolean;
  run(
    folderId: string | null,
    prompt: string,
    title: string,
  ): Promise<Result<{ chatId: string }>>;
}

export interface ScheduleDependencies {
  readonly store: ScheduleStore;
  readonly folders: FolderStore;
  readonly chats: ChatRunner;
  readonly clock: Clock;
  readonly timers: Timers;
}

/** F21: sends saved prompts while the app is open. */
export class ScheduleService {
  private cancel: () => void = () => undefined;
  private isStopped = false;
  /** So a second look or "Run now" cannot start the same task meanwhile. */
  private readonly starting = new Set<string>();

  constructor(private readonly deps: ScheduleDependencies) {}

  /** Times missed while the app was closed are skipped. */
  async start(): Promise<void> {
    const all = await this.deps.store.list();
    if (all.ok) {
      const now = this.deps.clock.now();
      for (const task of all.value) {
        if (new Date(task.nextRunAt) > now) continue;
        await this.deps.store.put({
          ...task,
          nextRunAt: nextRun(task, now).toISOString(),
        });
      }
    }
    this.wait();
  }

  stop(): void {
    this.isStopped = true;
    this.cancel();
  }

  /** Starts what is due, then sets the next time. */
  async look(): Promise<void> {
    const all = await this.deps.store.list();
    if (!all.ok) return;
    const now = this.deps.clock.now();
    for (const task of all.value) {
      if (task.isOn && new Date(task.nextRunAt) <= now) await this.fire(task);
    }
  }

  async list(): Promise<Result<readonly ScheduledTask[]>> {
    const all = await this.deps.store.list();
    if (!all.ok) return all;
    return ok(await Promise.all(all.value.map((task) => this.shown(task))));
  }

  /** As the window sees it: the folder looked up, the chat id left out. */
  private async shown(stored: StoredTask): Promise<ScheduledTask> {
    const { taskId, name, prompt, every, time, weekday, isOn } = stored;
    const { nextRunAt, lastRunAt, lastError, folderId } = stored;
    const found =
      folderId === null ? undefined : await this.deps.folders.get(folderId);
    let folder: ScheduledTask["folder"] = null;
    if (found?.ok === true) {
      const { path, trusted } = found.value;
      folder = {
        folderId: found.value.folderId,
        name: found.value.name,
        path,
        trusted,
      };
    }
    return {
      taskId,
      name,
      prompt,
      every,
      time,
      weekday,
      isOn,
      nextRunAt,
      lastRunAt,
      lastError,
      folder,
    };
  }

  async save(draft: ScheduleDraft): Promise<Result<void>> {
    // Only a folder the dialog gave can be named (S16).
    if (draft.folderId !== null) {
      const folder = await this.deps.folders.get(draft.folderId);
      if (!folder.ok) return folder;
    }
    const old = await this.find(draft.taskId);
    if (draft.taskId !== null && !old.ok) return old;
    const kept = old.ok ? old.value : undefined;
    return this.deps.store.put({
      ...draft,
      taskId: draft.taskId ?? crypto.randomUUID(),
      nextRunAt: nextRun(draft, this.deps.clock.now()).toISOString(),
      lastRunAt: kept?.lastRunAt ?? null,
      lastError: null,
      lastChatId: kept?.lastChatId ?? null,
    });
  }

  delete(taskId: string): Promise<Result<void>> {
    return this.deps.store.remove(taskId);
  }

  async run(taskId: string): Promise<Result<void>> {
    const task = await this.find(taskId);
    return task.ok ? this.fire(task.value) : task;
  }

  private async find(taskId: string | null): Promise<Result<StoredTask>> {
    const all = await this.deps.store.list();
    if (!all.ok) return all;
    const found = all.value.find((task) => task.taskId === taskId);
    return found ? ok(found) : err("NOT_FOUND", "No such task");
  }

  private async fire(task: StoredTask): Promise<Result<void>> {
    const { taskId, lastChatId } = task;
    const now = this.deps.clock.now();
    const nextRunAt = nextRun(task, now).toISOString();
    const isBusy =
      this.starting.has(taskId) ||
      (lastChatId !== null && this.deps.chats.isBusy(lastChatId));
    if (isBusy) {
      await this.deps.store.put({ ...task, nextRunAt });
      return err("SESSION_BUSY", "Its last chat is still busy");
    }
    this.starting.add(taskId);
    const sent = await this.deps.chats.run(
      task.folderId,
      task.prompt,
      task.name,
    );
    // Read again: it may have been changed or deleted while the chat started.
    const current = await this.find(taskId);
    if (current.ok) {
      await this.deps.store.put({
        ...current.value,
        nextRunAt,
        lastRunAt: now.toISOString(),
        lastError: sent.ok ? null : sent.error.code,
        lastChatId: sent.ok ? sent.value.chatId : current.value.lastChatId,
      });
    }
    this.starting.delete(taskId);
    return sent.ok ? ok(undefined) : sent;
  }

  private wait(): void {
    if (this.isStopped) return;
    this.cancel = this.deps.timers.after(LOOK_MS, () => {
      void this.look().then(() => {
        this.wait();
      });
    });
  }
}
