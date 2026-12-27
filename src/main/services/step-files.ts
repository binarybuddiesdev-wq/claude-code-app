import { err, ok, type Result } from "../../shared/errors";
import type { Editor, TextFiles } from "../ports";

export interface StepSource {
  /** The folder of the chat and the file a recorded step of it worked on. */
  stepFile(
    chatId: string,
    toolUseId: string,
  ): Promise<Result<{ cwd: string; path: string }>>;
}

/** What can be done with the file of a step (F46): the window names only the step. */
export class StepFiles {
  constructor(
    private readonly deps: {
      readonly chats: StepSource;
      readonly files: TextFiles;
      readonly editor: Editor;
    },
  ) {}

  async openInEditor(chatId: string, toolUseId: string): Promise<Result<void>> {
    const found = await this.locate(chatId, toolUseId);
    return found.ok ? this.deps.editor.open(found.value) : found;
  }

  /** The text now in the step's file; the adapter holds it to the folder (F47). */
  async read(
    chatId: string,
    toolUseId: string,
  ): Promise<Result<{ content: string }>> {
    const step = await this.deps.chats.stepFile(chatId, toolUseId);
    if (!step.ok) return step;
    const read = await this.deps.files.read(step.value.cwd, step.value.path);
    if (!read.ok) return read;
    return read.value === null
      ? err("FILE_GONE", "The file is not there any more")
      : ok({ content: read.value });
  }

  private async locate(
    chatId: string,
    toolUseId: string,
  ): Promise<Result<string>> {
    const step = await this.deps.chats.stepFile(chatId, toolUseId);
    if (!step.ok) return step;
    const found = await this.deps.files.locate(step.value.cwd, step.value.path);
    return found.ok ? ok(found.value) : found;
  }
}
