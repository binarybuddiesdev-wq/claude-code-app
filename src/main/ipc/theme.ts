import { ok } from "../../shared/errors";
import type { Theme } from "../../shared/chat";
import {
  CHANNELS,
  NoRequestSchema,
  ThemeSetRequestSchema,
} from "../../shared/ipc";
import type { SettingsStore } from "../ports";
import type { Handle } from "./register";

/** F11: kept in settings, and applied to the window at once. */
export function registerThemeChannels(
  handle: Handle,
  settings: SettingsStore,
  apply: (theme: Theme) => void,
): void {
  handle(CHANNELS.themeGet, NoRequestSchema, async () =>
    ok((await settings.get()).theme),
  );
  handle(CHANNELS.themeSet, ThemeSetRequestSchema, async ({ theme }) => {
    const saved = await settings.setTheme(theme);
    if (saved.ok) apply(theme);
    return saved;
  });
}
