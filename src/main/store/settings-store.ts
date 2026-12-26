import { z } from "zod";
import {
  EffortChoiceSchema,
  ModelChoiceSchema,
  PermissionModeSchema,
  ThemeSchema,
  type Theme,
  type EffortChoice,
  type ModelChoice,
  type PermissionMode,
} from "../../shared/chat";
import {
  DEFAULT_PREFERENCES,
  PreferencesSchema,
  type Preferences,
} from "../../shared/preferences";
import type { Result } from "../../shared/errors";
import type { Settings, SettingsStore } from "../ports";
import { createQueue } from "./in-turn";
import { readJson, writeJson } from "./json-file";

const shape = PreferencesSchema.shape;
const SettingsSchema = z.object({
  name: shape.name.default(DEFAULT_PREFERENCES.name),
  instructions: shape.instructions.default(DEFAULT_PREFERENCES.instructions),
  sendKey: shape.sendKey.default(DEFAULT_PREFERENCES.sendKey),
  isGreetingByName: shape.isGreetingByName.default(
    DEFAULT_PREFERENCES.isGreetingByName,
  ),
  isNotifyingReplies: shape.isNotifyingReplies.default(
    DEFAULT_PREFERENCES.isNotifyingReplies,
  ),
  isNotifyingApprovals: shape.isNotifyingApprovals.default(
    DEFAULT_PREFERENCES.isNotifyingApprovals,
  ),
  isKeepingAwake: shape.isKeepingAwake.default(
    DEFAULT_PREFERENCES.isKeepingAwake,
  ),
  transcriptWidth: shape.transcriptWidth.default(
    DEFAULT_PREFERENCES.transcriptWidth,
  ),
  transcriptView: shape.transcriptView.default(
    DEFAULT_PREFERENCES.transcriptView,
  ),
  motion: shape.motion.default(DEFAULT_PREFERENCES.motion),
  isScrollingOnSend: shape.isScrollingOnSend.default(
    DEFAULT_PREFERENCES.isScrollingOnSend,
  ),
  codeFontSize: shape.codeFontSize.default(DEFAULT_PREFERENCES.codeFontSize),
  isOpenAtLogin: shape.isOpenAtLogin.default(DEFAULT_PREFERENCES.isOpenAtLogin),
  textSize: shape.textSize.default(DEFAULT_PREFERENCES.textSize),
  chatFont: shape.chatFont.default(DEFAULT_PREFERENCES.chatFont),
  hiddenPages: shape.hiddenPages.default(DEFAULT_PREFERENCES.hiddenPages),
  interfaceFont: shape.interfaceFont.default(DEFAULT_PREFERENCES.interfaceFont),
  contrast: shape.contrast.default(DEFAULT_PREFERENCES.contrast),
  popups: shape.popups.default(DEFAULT_PREFERENCES.popups),
  isVirtualized: shape.isVirtualized.default(DEFAULT_PREFERENCES.isVirtualized),
  isUsingSingleKeys: shape.isUsingSingleKeys.default(
    DEFAULT_PREFERENCES.isUsingSingleKeys,
  ),
  codeThemeLight: shape.codeThemeLight.default(
    DEFAULT_PREFERENCES.codeThemeLight,
  ),
  codeThemeDark: shape.codeThemeDark.default(DEFAULT_PREFERENCES.codeThemeDark),
  codeFont: shape.codeFont.default(DEFAULT_PREFERENCES.codeFont),
  fullName: shape.fullName.default(DEFAULT_PREFERENCES.fullName),
  work: shape.work.default(DEFAULT_PREFERENCES.work),
  replyLanguage: shape.replyLanguage.default(DEFAULT_PREFERENCES.replyLanguage),
  isMemoryOn: shape.isMemoryOn.default(DEFAULT_PREFERENCES.isMemoryOn),
  isKeptInTray: shape.isKeptInTray.default(DEFAULT_PREFERENCES.isKeptInTray),
  isQuickEntry: shape.isQuickEntry.default(DEFAULT_PREFERENCES.isQuickEntry),
  archiveAfter: shape.archiveAfter.default(DEFAULT_PREFERENCES.archiveAfter),
  theme: ThemeSchema.default("system"),
  mode: PermissionModeSchema.default("auto"),
  model: ModelChoiceSchema.default("default"),
  effort: EffortChoiceSchema.default("default"),
});
const DEFAULTS: Settings = {
  ...DEFAULT_PREFERENCES,
  theme: "system",
  mode: "auto",
  model: "default",
  effort: "default",
};
/** For a file that cannot be read: the mode that asks most. */
const CAUTIOUS: Settings = { ...DEFAULTS, mode: "manual" };

export class FileSettingsStore implements SettingsStore {
  /** One read or write at a time, so no change is lost and none is read too early. */
  private readonly inTurn = createQueue();

  constructor(private readonly path: string) {}

  get(): Promise<Settings> {
    return this.inTurn(() => this.read());
  }

  setTheme(theme: Theme): Promise<Result<void>> {
    return this.change({ theme });
  }

  setMode(mode: PermissionMode): Promise<Result<void>> {
    return this.change({ mode });
  }

  setModel(model: ModelChoice): Promise<Result<void>> {
    return this.change({ model });
  }

  setEffort(effort: EffortChoice): Promise<Result<void>> {
    return this.change({ effort });
  }

  setPreferences(change: Partial<Preferences>): Promise<Result<void>> {
    return this.change(change);
  }

  private change(part: Partial<Settings>): Promise<Result<void>> {
    return this.inTurn(async () =>
      writeJson(this.path, { ...(await this.read()), ...part }),
    );
  }

  private async read(): Promise<Settings> {
    const read = await readJson(this.path, SettingsSchema, DEFAULTS);
    return read.ok ? read.value : CAUTIOUS;
  }
}
