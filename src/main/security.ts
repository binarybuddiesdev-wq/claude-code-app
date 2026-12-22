import { isAbsolute, join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import type {
  BrowserWindowConstructorOptions,
  CustomScheme,
  Net,
  Protocol,
  Session,
  WebPreferences,
} from "electron";

const APP_SCHEME = "app";
const APP_HOST = "claude-code-app";
export const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;
export const APP_ENTRY_URL = `${APP_ORIGIN}/index.html`;

/** In-process only: privileged schemes are not registered with Windows (S2, S8). */
export const APP_SCHEME_PRIVILEGES: CustomScheme = {
  scheme: APP_SCHEME,
  privileges: { standard: true, secure: true },
};

const CSP_HEADER = "Content-Security-Policy";
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1"]);

/** S1 and S7. */
export function buildWebPreferences(options: {
  readonly preloadPath: string;
  readonly isPackaged: boolean;
}): WebPreferences {
  return {
    preload: options.preloadPath,
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    webSecurity: true,
    allowRunningInsecureContent: false,
    webviewTag: false,
    // Its dictionaries are downloaded from a server (S36).
    spellcheck: false,
    devTools: !options.isPackaged,
  };
}

// Chromium honours these whatever the page's settings say, and any program on
// the PC could then read and drive the window.
export function isDebuggingAsked(commandLine: {
  hasSwitch(name: string): boolean;
}): boolean {
  return ["remote-debugging-port", "remote-debugging-pipe"].some((name) =>
    commandLine.hasSwitch(name),
  );
}

/** 05-UI §4: the app draws its own top row; Windows draws only its three buttons. */
export function titleBarColors(isDark: boolean) {
  // --bg-app and --text from renderer/styles/tokens.css.
  return isDark
    ? { color: "#191919", symbolColor: "#f2f2f2" }
    : { color: "#faf9f5", symbolColor: "#141413" };
}

/** One pixel less than the header, so its bottom line stays visible. */
const TITLE_BAR_HEIGHT = 43;

/** The only way the app builds its window, so the S1 preferences cannot be bypassed. */
export function createMainWindow<Window>(
  windowConstructor: new (options: BrowserWindowConstructorOptions) => Window,
  options: Parameters<typeof buildWebPreferences>[0] & {
    readonly isDark: boolean;
  },
): Window {
  return new windowConstructor({
    title: "Claude Code App",
    width: 1200,
    height: 800,
    minWidth: 720,
    minHeight: 520,
    show: false,
    // Painted before the page is, so a dark theme never flashes white.
    backgroundColor: titleBarColors(options.isDark).color,
    titleBarStyle: "hidden",
    titleBarOverlay: {
      ...titleBarColors(options.isDark),
      height: TITLE_BAR_HEIGHT,
    },
    webPreferences: buildWebPreferences(options),
  });
}

/** S3. The dev server origin is added only where S3 allows it, and only in development. */
export function buildContentSecurityPolicy(
  devServerOrigin: string | undefined,
): string {
  const dev = devServerOrigin === undefined ? [] : [devServerOrigin];
  const devSocket =
    devServerOrigin === undefined
      ? []
      : [devServerOrigin.replace(/^http:/, "ws:")];
  const directives: readonly (readonly [string, readonly string[]])[] = [
    ["default-src", ["'none'"]],
    ["script-src", ["'self'", ...dev]],
    ["style-src", ["'self'", "'unsafe-inline'", ...dev]],
    ["img-src", ["'self'", "data:", "blob:", ...dev]],
    ["font-src", ["'self'", ...dev]],
    ["connect-src", dev.length === 0 ? ["'none'"] : [...dev, ...devSocket]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'none'"]],
    ["form-action", ["'none'"]],
    ["frame-ancestors", ["'none'"]],
  ];
  return directives
    .map(([name, sources]) => `${name} ${sources.join(" ")}`)
    .join("; ");
}

/** The dev server origin, accepted only as a plain-http loopback URL so no remote page can ever load (S2). */
export function devServerOriginFrom(
  url: string | undefined,
): string | undefined {
  if (url === undefined || !URL.canParse(url)) {
    return undefined;
  }
  const parsed = new URL(url);
  const isLoopbackHttp =
    parsed.protocol === "http:" && LOOPBACK_HOSTS.has(parsed.hostname);
  return isLoopbackHttp ? parsed.origin : undefined;
}

/** Returns new headers carrying exactly one policy header, replacing any existing one. */
export function withContentSecurityPolicy(
  headers: Readonly<Record<string, readonly string[]>> | undefined,
  policy: string,
): Record<string, string[]> {
  const kept = Object.entries(headers ?? {})
    .filter(([name]) => name.toLowerCase() !== CSP_HEADER.toLowerCase())
    .map(([name, values]) => [name, [...values]] as const);
  return { ...Object.fromEntries(kept), [CSP_HEADER]: [policy] };
}

/**
 * Maps an `app://` request to a file inside `rootDir`, or null when the URL is not an
 * app URL or would resolve outside the folder (S2).
 */
export function resolveAppAssetPath(
  rootDir: string,
  url: string,
): string | null {
  if (!URL.canParse(url)) {
    return null;
  }
  const parsed = new URL(url);
  if (parsed.protocol !== `${APP_SCHEME}:` || parsed.host !== APP_HOST) {
    return null;
  }
  const pathname = safeDecode(parsed.pathname);
  if (pathname === null || pathname.includes("\0")) {
    return null;
  }
  const filePath = join(rootDir, pathname === "/" ? "index.html" : pathname);
  const fromRoot = relative(rootDir, filePath);
  const isInside =
    fromRoot !== "" && !fromRoot.startsWith("..") && !isAbsolute(fromRoot);
  return isInside ? filePath : null;
}

function safeDecode(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    // Malformed percent-encoding is a bad request, answered as "not found".
    return null;
  }
}

/** `scheme://host[:port]`, also for the custom app scheme, whose WHATWG origin is "null". */
export function originOf(url: string): string | null {
  if (!URL.canParse(url)) {
    return null;
  }
  const parsed = new URL(url);
  return parsed.host === "" ? null : `${parsed.protocol}//${parsed.host}`;
}

/** S15: only the window's own main frame, showing an allowed origin, may call IPC. */
export function isTrustedSender<Frame extends { readonly url: string }>(
  senderFrame: Frame | null,
  mainFrame: Frame,
  allowedOrigins: readonly string[],
): boolean {
  if (senderFrame === null || senderFrame !== mainFrame) {
    return false;
  }
  const origin = originOf(senderFrame.url);
  return origin !== null && allowedOrigins.includes(origin);
}

interface Refusable {
  preventDefault(): void;
}

/** The part of `WebContents` the guards need. */
interface Guarded {
  on(
    event: "will-navigate" | "will-redirect",
    listener: (event: Refusable) => void,
  ): unknown;
  setWindowOpenHandler(handler: () => { action: "deny" }): void;
}

/** The part of `Session` the denials need. */
interface Deniable {
  setPermissionRequestHandler(
    handler: (
      contents: unknown,
      permission: unknown,
      callback: (granted: boolean) => void,
    ) => void,
  ): void;
  setPermissionCheckHandler(handler: () => boolean): void;
}

/** S4. */
export function applyNavigationGuards(contents: Guarded): void {
  contents.on("will-navigate", (event) => {
    event.preventDefault();
  });
  contents.on("will-redirect", (event) => {
    event.preventDefault();
  });
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
}

/** S5. */
export function applyPermissionDenials(session: Deniable): void {
  session.setPermissionRequestHandler((_contents, _permission, callback) => {
    callback(false);
  });
  session.setPermissionCheckHandler(() => false);
}

/** S3 for every http(s) response, which in development includes the Vite dev server. */
export function applyContentSecurityPolicy(
  session: Session,
  policy: string,
): void {
  session.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: withContentSecurityPolicy(
        details.responseHeaders,
        policy,
      ),
    });
  });
}

/** S2 and S3: serves the renderer build folder over `app://`, each response with the policy. */
export function registerAppProtocol(
  protocol: Protocol,
  net: Net,
  rootDir: string,
  policy: string,
): void {
  protocol.handle(APP_SCHEME, async (request) => {
    const filePath = resolveAppAssetPath(rootDir, request.url);
    if (filePath === null) {
      return notFound(policy);
    }
    const file = await net
      .fetch(pathToFileURL(filePath).toString())
      // A missing file is an expected outcome of a bad URL, answered as "not found".
      .catch(() => null);
    if (file === null || !file.ok) {
      return notFound(policy);
    }
    const headers = new Headers(file.headers);
    headers.set(CSP_HEADER, policy);
    return new Response(file.body, { status: 200, headers });
  });
}

function notFound(policy: string): Response {
  return new Response("Not found", {
    status: 404,
    headers: { [CSP_HEADER]: policy },
  });
}
