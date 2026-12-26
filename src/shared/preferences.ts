/** Settings the user chooses in F13, beyond theme, model, effort and mode. */
import { z } from "zod";

/** The desktop app's choices for "What best describes your work?". */
export const WORKS = [
  "Product management",
  "Engineering",
  "Human resources",
  "Finance",
  "Marketing",
  "Sales",
  "Operations",
  "Data science",
  "Design",
  "Legal",
  "Scientist",
  "Student",
  "Founder",
  "Healthcare",
  "Writer",
  "Educator",
  "Consultant",
  "Researcher",
  "Software engineer",
  "Other",
] as const;

/** The desktop app's language menu, here for what Claude replies in (F28). */
export const REPLY_LANGUAGES = [
  "English",
  "Français",
  "Deutsch",
  "Hindi",
  "Indonesia",
  "Italiano",
  "日本語",
  "한국어",
  "Português (Brasil)",
  "Español",
] as const;

export const PreferencesSchema = z.strictObject({
  /** Told to every chat; empty (Default) is not said. */
  replyLanguage: z.enum(["", ...REPLY_LANGUAGES]),
  /** Claude Code's own memory across chats; off applies from a chat's next start. */
  isMemoryOn: z.boolean(),
  /** For the greeting (F24). */
  name: z.string().max(50),
  /** Shown by the avatar. */
  fullName: z.string().max(100),
  /** Told to every chat; empty is not said. */
  work: z.enum(["", ...WORKS]),
  /** Added to every chat's instructions. */
  instructions: z.string().max(20_000),
  sendKey: z.enum(["enter", "ctrl-enter"]),
  isGreetingByName: z.boolean(),
  isNotifyingReplies: z.boolean(),
  isNotifyingApprovals: z.boolean(),
  isKeepingAwake: z.boolean(),
  /** Closing the window hides it; the app stays in the system tray. */
  isKeptInTray: z.boolean(),
  /** Days without activity after which a chat is archived (F15). */
  archiveAfter: z.enum(["never", "1", "7", "30"]),
  /** Ctrl+Alt+Space brings the app forward from anywhere. */
  isQuickEntry: z.boolean(),
  transcriptWidth: z.enum(["narrow", "medium", "wide"]),
  /** Focus leaves out the steps Claude takes (F26). */
  transcriptView: z.enum(["normal", "focus", "thinking", "verbose"]),
  motion: z.enum(["system", "reduced"]),
  isScrollingOnSend: z.boolean(),
  codeFontSize: z.enum(["12", "13", "14", "16"]),
  isOpenAtLogin: z.boolean(),
  textSize: z.enum(["small", "default", "large"]),
  chatFont: z.enum(["sans", "serif"]),
  /** Pages the sidebar leaves out; one added later is shown (F33). */
  hiddenPages: z
    .array(z.enum(["projects", "scheduled", "plugins"]))
    .max(3)
    .readonly(),
  interfaceFont: z.enum(["default", "system", "serif"]),
  contrast: z.enum(["system", "increased"]),
  /** Whether a popup goes by itself or stays until closed. */
  popups: z.enum(["auto", "stay"]),
  /** Older messages out of view are not laid out. */
  isVirtualized: z.boolean(),
  isUsingSingleKeys: z.boolean(),
  codeThemeLight: z.enum(["app", "github", "solarized"]),
  codeThemeDark: z.enum(["app", "github", "one"]),
  /** An installed font's name; empty is the app's own. It goes into a style. */
  codeFont: z
    .string()
    .max(60)
    .regex(/^[\w .-]*$/),
});
export type Preferences = z.infer<typeof PreferencesSchema>;

export const DEFAULT_PREFERENCES: Preferences = {
  name: "",
  fullName: "",
  work: "",
  instructions: "",
  replyLanguage: "",
  isMemoryOn: true,
  sendKey: "enter",
  isGreetingByName: true,
  isNotifyingReplies: true,
  isNotifyingApprovals: true,
  isKeepingAwake: false,
  isKeptInTray: false,
  archiveAfter: "never",
  isQuickEntry: false,
  transcriptWidth: "narrow",
  transcriptView: "normal",
  motion: "system",
  isScrollingOnSend: true,
  codeFontSize: "13",
  isOpenAtLogin: false,
  textSize: "default",
  chatFont: "serif",
  hiddenPages: [],
  interfaceFont: "default",
  contrast: "system",
  popups: "auto",
  isVirtualized: true,
  isUsingSingleKeys: true,
  codeThemeLight: "app",
  codeThemeDark: "app",
  codeFont: "",
};
