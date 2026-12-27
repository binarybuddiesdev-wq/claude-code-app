import { CHANNELS, StepRequestSchema } from "../../shared/ipc";
import type { StepFiles } from "../services/step-files";
import type { Handle } from "./register";

export function registerStepChannels(handle: Handle, steps: StepFiles): void {
  handle(CHANNELS.stepsOpenInEditor, StepRequestSchema, (request) =>
    steps.openInEditor(request.chatId, request.toolUseId),
  );
  handle(CHANNELS.stepsRead, StepRequestSchema, (request) =>
    steps.read(request.chatId, request.toolUseId),
  );
}
