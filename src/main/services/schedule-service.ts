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
  private readonly starting = new Map<string, Promise<unknown>>();

  constructor(private readonly deps: ScheduleDependencies) {}

  /** Times missed while the app was closed are skipped. */
  async start(): Promise<void> {
    const all = await this.deps.store.list();
    if (all.ok) {
      const now = this.deps.clock.now();
      for (const task of all.value) {
        if (new Date(task.nextRunAt) > now) continue;
        await this.skip(task.taskId, now);
      }
    }
    this.wait();
  }

  /** Resolves when no run is starting, so quit can end everything started (S22). */
  async stop(): Promise<void> {
    this.isStopped = true;
    this.cancel();
    await Promise.allSettled(this.starting.values());
  }

  /** Starts what is due, then sets the next time. */
  async look(): Promise<void> {
    const all = await this.deps.store.list();
    if (!all.ok) return;
    const now = this.deps.clock.now();
    for (const { taskId } of all.value) {
      // Read now: it may have been switched off or deleted during this pass.
      const task = await this.find(taskId);
      if (!task.ok || !task.value.isOn) continue;
      if (new Date(task.value.nextRunAt) <= now) await this.fire(task.value);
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
    const saved = {
      ...draft,
      taskId: draft.taskId ?? crypto.randomUUID(),
      nextRunAt: nextRun(draft, this.deps.clock.now()).toISOString(),
      lastError: null,
    };
    const { taskId } = draft;
    if (taskId === null) {
      return this.deps.store.put({
        ...saved,
        lastRunAt: null,
        lastChatId: null,
      });
    }
    // Merged inside the store's turn, so a run that is just ending is not undone.
    return this.deps.store.update(taskId, (current) => ({
      ...current,
      ...saved,
    }));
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
    if (this.isStopped) return err("IO_ERROR", "The app is closing");
    const isBusy =
      this.starting.has(taskId) ||
      (lastChatId !== null && this.deps.chats.isBusy(lastChatId));
    if (isBusy) {
      await this.skip(taskId, this.deps.clock.now());
      return err("SESSION_BUSY", "Its last chat is still busy");
    }
    const run = this.send(task);
    this.starting.set(taskId, run);
    return run.finally(() => this.starting.delete(taskId));
  }

  private async send(task: StoredTask): Promise<Result<void>> {
    const now = this.deps.clock.now();
    // Moved on first: if that cannot be written, nothing is sent, or it would be
    // sent again at every look.
    const moved = await this.deps.store.update(task.taskId, (current) => ({
      ...current,
      nextRunAt: nextRun(current, now).toISOString(),
    }));
    if (!moved.ok) return moved;
    const sent = await this.deps.chats.run(
      task.folderId,
      task.prompt,
      task.name,
    );
    await this.deps.store.update(task.taskId, (current) => ({
      ...current,
      lastRunAt: now.toISOString(),
      lastError: sent.ok ? null : sent.error.code,
      lastChatId: sent.ok ? sent.value.chatId : current.lastChatId,
    }));
    return sent.ok ? ok(undefined) : sent;
  }

  /** Moves to the next time without running. */
  private async skip(taskId: string, now: Date): Promise<void> {
    await this.deps.store.update(taskId, (task) => ({
      ...task,
      nextRunAt: nextRun(task, now).toISOString(),
    }));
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
