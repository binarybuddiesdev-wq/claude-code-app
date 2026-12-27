import {
  CHANNELS,
  StepRequestSchema,
  UndoRequestSchema,
} from "../../shared/ipc";
import type { StepFiles } from "../services/step-files";
import type { UndoService } from "../services/undo-service";
import type { Handle } from "./register";

export function registerStepChannels(
  handle: Handle,
  steps: StepFiles,
  undo: UndoService,
): void {
  handle(CHANNELS.undoPreview, UndoRequestSchema, (request) =>
    undo.preview(request.chatId, request.checkpoint),
  );
  handle(CHANNELS.undoRun, UndoRequestSchema, (request) =>
    undo.run(request.chatId, request.checkpoint),
  );
  handle(CHANNELS.stepsOpenInEditor, StepRequestSchema, (request) =>
    steps.openInEditor(request.chatId, request.toolUseId),
  );
  handle(CHANNELS.stepsRead, StepRequestSchema, (request) =>
    steps.read(request.chatId, request.toolUseId),
  );
}
