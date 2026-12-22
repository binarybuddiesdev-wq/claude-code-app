import type { Api } from "../shared/ipc";

declare global {
  interface Window {
    readonly claudeCodeApp: Api;
  }
}

/** The single place that reads what the preload exposed (07 §3). */
export const windowApi = (): Api => window.claudeCodeApp;
