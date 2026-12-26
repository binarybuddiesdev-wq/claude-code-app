import { ok } from "../../shared/errors";
import { CHANNELS, NoRequestSchema } from "../../shared/ipc";
import type { Updates } from "../ports";
import type { Handle } from "./register";

export function registerUpdateChannels(
  handle: Handle,
  updates: Updates,
  progress: (percent: number) => void,
): void {
  handle(CHANNELS.updatesCheck, NoRequestSchema, () => updates.check());
  handle(CHANNELS.updatesDownload, NoRequestSchema, () =>
    updates.download(progress),
  );
  handle(CHANNELS.updatesInstall, NoRequestSchema, () => {
    updates.install();
    return Promise.resolve(ok(undefined));
  });
}
