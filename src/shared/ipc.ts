/**
 * The typed object the preload exposes as `window.claudeCodeApp` (02-ARCHITECTURE §5).
 * Phase 0 exposes no functions yet; each IPC channel adds its function here.
 */
export type Api = Readonly<Record<string, never>>;
