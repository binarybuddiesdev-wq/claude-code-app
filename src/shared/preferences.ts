/** Settings the user chooses in F13, beyond theme, model, effort and mode. */
import { z } from "zod";

export const PreferencesSchema = z.strictObject({
  /** For the greeting (F24). */
  name: z.string().max(50),
  /** Added to every chat's instructions. */
  instructions: z.string().max(20_000),
  sendKey: z.enum(["enter", "ctrl-enter"]),
  isGreetingByName: z.boolean(),
  isNotifyingReplies: z.boolean(),
  isNotifyingApprovals: z.boolean(),
  isKeepingAwake: z.boolean(),
  transcriptWidth: z.enum(["narrow", "medium", "wide"]),
  /** Focus leaves out the steps Claude takes (F26). */
  transcriptView: z.enum(["normal", "focus"]),
  motion: z.enum(["system", "reduced"]),
  isScrollingOnSend: z.boolean(),
  codeFontSize: z.enum(["12", "13", "14", "16"]),
  isOpenAtLogin: z.boolean(),
  textSize: z.enum(["small", "default", "large"]),
  chatFont: z.enum(["sans", "serif"]),
});
export type Preferences = z.infer<typeof PreferencesSchema>;

export const DEFAULT_PREFERENCES: Preferences = {
  name: "",
  instructions: "",
  sendKey: "enter",
  isGreetingByName: true,
  isNotifyingReplies: true,
  isNotifyingApprovals: true,
  isKeepingAwake: false,
  transcriptWidth: "narrow",
  transcriptView: "normal",
  motion: "system",
  isScrollingOnSend: true,
  codeFontSize: "13",
  isOpenAtLogin: false,
  textSize: "default",
  chatFont: "sans",
};
