import { z } from "zod";
import { ok } from "../../shared/errors";
import { CHANNELS, NoRequestSchema } from "../../shared/ipc";
import { PreferencesSchema, type Preferences } from "../../shared/preferences";
import type { SettingsStore } from "../ports";
import type { Handle } from "./register";

export function registerPreferenceChannels(
  handle: Handle,
  settings: SettingsStore,
  appVersion: string,
  /** Makes the window and Windows follow a choice. */
  apply: (preferences: Preferences) => void | Promise<void>,
): void {
  // Keeps the preferences and drops the other settings.
  const Picked = z.object(PreferencesSchema.shape);
  const read = async (): Promise<Preferences> =>
    Picked.parse(await settings.get());
  handle(CHANNELS.preferencesGet, NoRequestSchema, async () =>
    ok({ ...(await read()), appVersion }),
  );
  handle(
    CHANNELS.preferencesSet,
    PreferencesSchema.partial(),
    async (change) => {
      // An absent key stays absent, so only what was sent is changed.
      const sent: Partial<Preferences> = Object.fromEntries(
        Object.entries(change).filter(([, value]) => value !== undefined),
      );
      const saved = await settings.setPreferences(sent);
      if (saved.ok) await apply(await read());
      return saved;
    },
  );
}
