/** Settings the user chooses in F13, beyond theme, model, effort and mode. */
import { z } from "zod";

export const PreferencesSchema = z.strictObject({
  /** For the greeting (F24). */
  name: z.string().max(50),
  /** Added to every chat's instructions. */
  instructions: z.string().max(20_000),
  sendKey: z.enum(["enter", "ctrl-enter"]),
  isNotifying: z.boolean(),
  isOpenAtLogin: z.boolean(),
  textSize: z.enum(["small", "default", "large"]),
  chatFont: z.enum(["sans", "serif"]),
});
export type Preferences = z.infer<typeof PreferencesSchema>;

export const DEFAULT_PREFERENCES: Preferences = {
  name: "",
  instructions: "",
  sendKey: "enter",
  isNotifying: true,
  isOpenAtLogin: false,
  textSize: "default",
  chatFont: "sans",
};
