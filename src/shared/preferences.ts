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

export const PreferencesSchema = z.strictObject({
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
  sendKey: "enter",
  isGreetingByName: true,
  isNotifyingReplies: true,
  isNotifyingApprovals: true,
  isKeepingAwake: false,
  isKeptInTray: false,
  isQuickEntry: false,
  transcriptWidth: "narrow",
  transcriptView: "normal",
  motion: "system",
  isScrollingOnSend: true,
  codeFontSize: "13",
  isOpenAtLogin: false,
  textSize: "default",
  chatFont: "sans",
  interfaceFont: "default",
  contrast: "system",
  popups: "auto",
  isVirtualized: true,
  isUsingSingleKeys: true,
  codeThemeLight: "app",
  codeThemeDark: "app",
  codeFont: "",
};
