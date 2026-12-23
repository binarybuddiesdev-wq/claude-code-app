import { lazy } from "react";

/** Loaded when first opened, to keep the first screen within budget (05). */
export const LazyPlugins = lazy(async () => {
  const { PluginsPage } = await import("../features/plugins/PluginsPage");
  return { default: PluginsPage };
});
export const LazyScheduled = lazy(async () => {
  const { ScheduledPage } = await import("../features/scheduled/ScheduledPage");
  return { default: ScheduledPage };
});
