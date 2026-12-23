import { lazy } from "react";

/** Loaded when first opened, to keep the first screen within budget (05). */
export const LazySettings = lazy(async () => {
  const { SettingsDialog } = await import("./SettingsDialog");
  return { default: SettingsDialog };
});
