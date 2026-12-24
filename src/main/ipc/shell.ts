import { err, ok } from "../../shared/errors";
import {
  CHANNELS,
  CopyTextRequestSchema,
  NoRequestSchema,
  OpenExternalRequestSchema,
} from "../../shared/ipc";
import type { Shell } from "../ports";
import type { Handle } from "./register";

const OPENABLE = new Set(["https:", "http:"]);

export function registerShellChannels(
  handle: Handle,
  shell: Shell,
  dataFolder: string,
  claudeSettings: string,
): void {
  handle(CHANNELS.showClaudeSettings, NoRequestSchema, async () => {
    await shell.showFile(claudeSettings);
    return ok(undefined);
  });
  // The window names no path: there is one folder this can open.
  handle(CHANNELS.openDataFolder, NoRequestSchema, async () => {
    await shell.openFolder(dataFolder);
    return ok(undefined);
  });
  handle(CHANNELS.copyText, CopyTextRequestSchema, async ({ text }) => {
    await shell.copyText(text);
    return ok(undefined);
  });
  handle(CHANNELS.openExternal, OpenExternalRequestSchema, async ({ url }) => {
    // S12: every other scheme would hand chat content to another program.
    const parsed = URL.canParse(url) ? new URL(url) : undefined;
    if (parsed === undefined || !OPENABLE.has(parsed.protocol)) {
      return err("INVALID_REQUEST", "Only web links can be opened");
    }
    await shell.openExternal(parsed);
    return ok(undefined);
  });
}
