import {
  DEFAULT_PREFERENCES,
  type Preferences,
} from "../../src/shared/preferences";
import type {
  Clock,
  Timers,
  Dialogs,
  EventSink,
  Shell,
  StoredFolder,
  FolderStore,
  ClaudeLocator,
  Workspace,
  SettingsStore,
  SetupStamp,
  Settings,
  Editor,
  TextFiles,
  FileStamp,
  ReadSession,
  TerminalSession,
  TerminalSessions,
} from "../../src/main/ports";
import type { ChatEvent } from "../../src/shared/chat";
import type {
  EffortChoice,
  ModelChoice,
  PermissionMode,
  Theme,
} from "../../src/shared/chat";
import { err, ok, type Result } from "../../src/shared/errors";

export class FakeClock implements Clock {
  private ticks = 0;
  /** Each call is one second later than the last. */
  now(): Date {
    this.ticks += 1;
    return new Date(Date.UTC(2026, 0, 1, 0, 0, this.ticks));
  }
}

export class FakeFolderStore implements FolderStore {
  private readonly folders: StoredFolder[] = [];
  private readonly clock = new FakeClock();

  list(): Promise<Result<readonly StoredFolder[]>> {
    return Promise.resolve(ok([...this.folders]));
  }

  get(folderId: string): Promise<Result<StoredFolder>> {
    const found = this.folders.find((folder) => folder.folderId === folderId);
    return Promise.resolve(
      found ? ok(found) : err("NOT_FOUND", "No such folder"),
    );
  }

  upsert(path: string, name: string): Promise<Result<StoredFolder>> {
    const old = this.folders.findIndex((folder) => folder.path === path);
    const folder: StoredFolder = {
      folderId: this.folders[old]?.folderId ?? crypto.randomUUID(),
      path,
      name,
      trusted:
        this.folders[old]?.isRemoved === true
          ? false
          : (this.folders[old]?.trusted ?? false),
      lastUsedAt: this.clock.now().toISOString(),
    };
    if (old === -1) this.folders.push(folder);
    else this.folders[old] = folder;
    return Promise.resolve(ok(folder));
  }

  async setTrusted(folderId: string): Promise<Result<StoredFolder>> {
    const found = await this.get(folderId);
    if (!found.ok) return found;
    const trusted = { ...found.value, trusted: true };
    this.folders[this.folders.indexOf(found.value)] = trusted;
    return ok(trusted);
  }

  async setRemoved(folderId: string): Promise<Result<StoredFolder>> {
    const found = await this.get(folderId);
    if (!found.ok) return found;
    const removed = { ...found.value, isRemoved: true };
    this.folders[this.folders.indexOf(found.value)] = removed;
    return ok(removed);
  }
}

export class FakeDialogs implements Dialogs {
  folder: string | null = null;
  files: readonly string[] = [];
  pickFiles(): Promise<readonly string[]> {
    return Promise.resolve(this.files);
  }
  /** What the user answers in the confirm dialog. */
  isConfirmed = true;
  readonly asked: string[] = [];
  confirm(question: { readonly detail: string }): Promise<boolean> {
    this.asked.push(question.detail);
    return Promise.resolve(this.isConfirmed);
  }
  saveTarget: string | null = null;

  pickSaveTarget(): Promise<string | null> {
    return Promise.resolve(this.saveTarget);
  }

  pickFolder(): Promise<string | null> {
    return Promise.resolve(this.folder);
  }
}

export class FakeShell implements Shell {
  readonly trashed: string[] = [];
  trashFile(path: string): Promise<boolean> {
    this.trashed.push(path);
    return Promise.resolve(true);
  }
  readonly opened: string[] = [];
  readonly copied: string[] = [];
  readonly folders: string[] = [];
  readonly shown: string[] = [];
  readonly files: string[] = [];
  /** What Windows answers when asked to open a file. */
  canOpen = true;
  openFile(path: string): Promise<boolean> {
    this.files.push(path);
    return Promise.resolve(this.canOpen);
  }
  showFile(path: string): Promise<void> {
    this.shown.push(path);
    return Promise.resolve();
  }
  openFolder(path: string): Promise<void> {
    this.folders.push(path);
    return Promise.resolve();
  }
  copyText(text: string): Promise<void> {
    this.copied.push(text);
    return Promise.resolve();
  }
  openExternal(url: URL): Promise<void> {
    this.opened.push(url.href);
    return Promise.resolve();
  }
}

export class FakeEventSink implements EventSink {
  readonly events: { chatId: string; event: ChatEvent }[] = [];
  emit(chatId: string, event: ChatEvent): void {
    this.events.push({ chatId, event });
  }
}

export class FakeLocator implements ClaudeLocator {
  result: Result<{ path: string; version: string }> = ok({
    path: "C:\\tools\\claude.exe",
    version: "2.1.355",
  });
  readonly asked: (string | undefined)[] = [];
  locate(
    projectFolder?: string,
  ): Promise<Result<{ path: string; version: string }>> {
    this.asked.push(projectFolder);
    return Promise.resolve(this.result);
  }
}

export class FakeSetupStamp implements SetupStamp {
  value = "1";
  read(): Promise<string> {
    return Promise.resolve(this.value);
  }
}

export class FakeWorkspace implements Workspace {
  result: Result<string> = ok("C:\\workspace");
  ensure(): Promise<Result<string>> {
    return Promise.resolve(this.result);
  }
}

export class FakeSettingsStore implements SettingsStore {
  theme: Theme = "system";
  mode: PermissionMode = "auto";
  model: ModelChoice = "default";
  effort: EffortChoice = "default";
  writeResult: Result<void> = ok(undefined);
  preferences: Preferences = { ...DEFAULT_PREFERENCES };
  setPreferences(change: Partial<Preferences>): Promise<Result<void>> {
    if (this.writeResult.ok) Object.assign(this.preferences, change);
    return Promise.resolve(this.writeResult);
  }
  get(): Promise<Settings> {
    return Promise.resolve({
      ...this.preferences,
      theme: this.theme,
      mode: this.mode,
      model: this.model,
      effort: this.effort,
    });
  }
  setTheme(theme: Theme): Promise<Result<void>> {
    if (this.writeResult.ok) this.theme = theme;
    return Promise.resolve(this.writeResult);
  }
  setMode(mode: PermissionMode): Promise<Result<void>> {
    if (this.writeResult.ok) this.mode = mode;
    return Promise.resolve(this.writeResult);
  }
  setModel(model: ModelChoice): Promise<Result<void>> {
    if (this.writeResult.ok) this.model = model;
    return Promise.resolve(this.writeResult);
  }
  setEffort(effort: EffortChoice): Promise<Result<void>> {
    if (this.writeResult.ok) this.effort = effort;
    return Promise.resolve(this.writeResult);
  }
}

export class FakeTextFiles implements TextFiles {
  found: readonly string[] = [];
  readonly listed: string[] = [];
  list(folder: string, query: string): Promise<readonly string[]> {
    this.listed.push(`${folder} ${query}`);
    return Promise.resolve(this.found);
  }
  content: string | null = null;
  isThere = true;
  isFolder(): Promise<boolean> {
    return Promise.resolve(this.isThere);
  }
  readonly paths: string[] = [];
  isRefused = false;
  /** By path; a path not named has no file. */
  digests = new Map<string, string>();
  digest(_folder: string, path: string): Promise<Result<string | null>> {
    return Promise.resolve(
      this.isRefused
        ? err("IO_ERROR", "Refused")
        : ok(this.digests.get(path) ?? null),
    );
  }
  locate(folder: string, path: string): Promise<Result<string>> {
    this.paths.push(`${folder} ${path}`);
    return Promise.resolve(
      this.isRefused ? err("IO_ERROR", "Refused") : ok(path),
    );
  }
  read(_folder: string, path: string): Promise<Result<string | null>> {
    this.paths.push(path);
    return Promise.resolve(ok(this.content));
  }
}

export class FakeEditor implements Editor {
  readonly opened: string[] = [];
  open(path: string): Promise<Result<void>> {
    this.opened.push(path);
    return Promise.resolve(ok(undefined));
  }
}

export class FakeTimers implements Timers {
  private time = 0;
  private readonly waiting = new Set<{ at: number; run: () => void }>();

  get pending(): number {
    return this.waiting.size;
  }

  now(): number {
    return this.time;
  }

  after(ms: number, run: () => void): () => void {
    const timer = { at: this.time + ms, run };
    this.waiting.add(timer);
    return () => this.waiting.delete(timer);
  }

  advance(ms: number): void {
    this.time += ms;
    for (const timer of [...this.waiting]) {
      if (timer.at <= this.time && this.waiting.delete(timer)) timer.run();
    }
  }
}

export class FakeTerminalSessions implements TerminalSessions {
  readonly found = new Map<string, ReadSession>();
  readonly reads: string[] = [];

  list(): Promise<Result<readonly TerminalSession[]>> {
    return Promise.resolve(
      ok(
        [...this.found].map(([sessionId, { title, folder, mtimeMs }]) => ({
          sessionId,
          title,
          folder,
          updatedAt: new Date(mtimeMs).toISOString(),
          isTooLarge: false,
        })),
      ),
    );
  }

  read(sessionId: string): Promise<Result<ReadSession>> {
    this.reads.push(sessionId);
    const found = this.found.get(sessionId);
    return Promise.resolve(
      found ? ok(found) : err("NOT_FOUND", "No such session"),
    );
  }

  stamp(sessionId: string): Promise<FileStamp | null> {
    const found = this.found.get(sessionId);
    return Promise.resolve(
      found ? { size: found.size, mtimeMs: found.mtimeMs } : null,
    );
  }
}
