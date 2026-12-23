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
  apply: (preferences: Preferences) => void,
): void {
  const read = async (): Promise<Preferences> => {
    const all = await settings.get();
    return {
      name: all.name,
      instructions: all.instructions,
      sendKey: all.sendKey,
      isGreetingByName: all.isGreetingByName,
      isNotifyingReplies: all.isNotifyingReplies,
      isNotifyingApprovals: all.isNotifyingApprovals,
      isKeepingAwake: all.isKeepingAwake,
      transcriptWidth: all.transcriptWidth,
      motion: all.motion,
      transcriptView: all.transcriptView,
      isScrollingOnSend: all.isScrollingOnSend,
      codeFontSize: all.codeFontSize,
      isOpenAtLogin: all.isOpenAtLogin,
      textSize: all.textSize,
      chatFont: all.chatFont,
    };
  };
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
      if (saved.ok) apply(await read());
      return saved;
    },
  );
}
