import { join, resolve } from "node:path";
import type { BrowserWindowConstructorOptions } from "electron";
import { describe, expect, it } from "vitest";
import {
  APP_ENTRY_URL,
  APP_ORIGIN,
  buildContentSecurityPolicy,
  applyNavigationGuards,
  applyPermissionDenials,
  buildWebPreferences,
  createMainWindow,
  devServerOriginFrom,
  isTrustedSender,
  originOf,
  resolveAppAssetPath,
  withContentSecurityPolicy,
} from "../../../src/main/security";

const S3_POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

describe("buildWebPreferences", () => {
  it("sets every S1 preference and allows DevTools only when not packaged", () => {
    expect(
      buildWebPreferences({ preloadPath: "preload.cjs", isPackaged: false }),
    ).toEqual({
      preload: "preload.cjs",
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      spellcheck: false,
      devTools: true,
    });
  });

  it("disables DevTools in the packaged build (S7)", () => {
    const preferences = buildWebPreferences({
      preloadPath: "p.cjs",
      isPackaged: true,
    });

    expect(preferences.devTools).toBe(false);
  });
});

describe("buildContentSecurityPolicy", () => {
  it("returns exactly the S3 policy when there is no dev server", () => {
    expect(buildContentSecurityPolicy(undefined)).toBe(S3_POLICY);
  });

  it("adds the dev server origin where S3 allows it and nowhere else", () => {
    const policy = buildContentSecurityPolicy("http://localhost:5173");

    expect(policy).toBe(
      "default-src 'none'; script-src 'self' http://localhost:5173; style-src 'self' 'unsafe-inline' http://localhost:5173; img-src 'self' data: blob: http://localhost:5173; font-src 'self' http://localhost:5173; connect-src http://localhost:5173 ws://localhost:5173; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    );
  });

  it("never allows unsafe-inline or unsafe-eval for scripts", () => {
    for (const origin of [undefined, "http://localhost:5173"]) {
      const scriptSrc = buildContentSecurityPolicy(origin)
        .split("; ")
        .find((directive) => directive.startsWith("script-src"));

      expect(scriptSrc).not.toMatch(/unsafe-inline|unsafe-eval/);
    }
  });
});

describe("devServerOriginFrom", () => {
  it.each([
    ["http://localhost:5173", "http://localhost:5173"],
    ["http://localhost:5173/", "http://localhost:5173"],
    ["http://127.0.0.1:5174/index.html", "http://127.0.0.1:5174"],
  ])("accepts the loopback http URL %s", (url, origin) => {
    expect(devServerOriginFrom(url)).toBe(origin);
  });

  it.each([
    ["missing", undefined],
    ["empty", ""],
    ["not a URL", "localhost:5173"],
    ["https", "https://localhost:5173"],
    ["remote host", "http://example.com:5173"],
    ["file", "file:///C:/index.html"],
  ])("rejects a %s value", (_label, url) => {
    expect(devServerOriginFrom(url)).toBeUndefined();
  });
});

describe("withContentSecurityPolicy", () => {
  it("adds the policy header and keeps the other headers", () => {
    const headers = withContentSecurityPolicy(
      { "Content-Type": ["text/html"] },
      "x",
    );

    expect(headers).toEqual({
      "Content-Type": ["text/html"],
      "Content-Security-Policy": ["x"],
    });
  });

  it("replaces an existing policy header whatever its case", () => {
    const headers = withContentSecurityPolicy(
      {
        "content-security-policy": ["default-src *"],
        "CONTENT-SECURITY-POLICY": ["y"],
      },
      "x",
    );

    expect(headers).toEqual({ "Content-Security-Policy": ["x"] });
  });

  it("works when the response has no headers", () => {
    expect(withContentSecurityPolicy(undefined, "x")).toEqual({
      "Content-Security-Policy": ["x"],
    });
  });

  it("does not modify the headers object it was given", () => {
    const original = { "content-security-policy": ["default-src *"] };

    withContentSecurityPolicy(original, "x");

    expect(original).toEqual({ "content-security-policy": ["default-src *"] });
  });
});

describe("resolveAppAssetPath", () => {
  const root = resolve("renderer-root");

  it("serves index.html for the app root", () => {
    expect(resolveAppAssetPath(root, `${APP_ORIGIN}/`)).toBe(
      join(root, "index.html"),
    );
  });

  it("serves the entry URL", () => {
    expect(resolveAppAssetPath(root, APP_ENTRY_URL)).toBe(
      join(root, "index.html"),
    );
  });

  it("serves a nested asset and ignores the query and fragment", () => {
    expect(
      resolveAppAssetPath(root, `${APP_ORIGIN}/assets/main-1a2b.js?v=1#x`),
    ).toBe(join(root, "assets", "main-1a2b.js"));
  });

  it("decodes percent-encoded names", () => {
    expect(resolveAppAssetPath(root, `${APP_ORIGIN}/assets/a%20b.css`)).toBe(
      join(root, "assets", "a b.css"),
    );
  });

  it.each([
    ["encoded backslash traversal", `${APP_ORIGIN}/%5c..%5c..%5csecret.txt`],
    ["encoded slash traversal", `${APP_ORIGIN}/assets%2f..%2f..%2fsecret.txt`],
    ["a null byte", `${APP_ORIGIN}/index.html%00.js`],
    ["malformed percent encoding", `${APP_ORIGIN}/%E0%A4%A`],
    ["another host", "app://evil/index.html"],
    ["another scheme", "file:///C:/index.html"],
    ["a remote URL", "https://example.com/index.html"],
    ["text that is not a URL", "index.html"],
  ])("refuses %s", (_label, url) => {
    expect(resolveAppAssetPath(root, url)).toBeNull();
  });

  it("keeps a plain dot-dot path inside the root because the URL parser removes it", () => {
    expect(resolveAppAssetPath(root, `${APP_ORIGIN}/../../index.html`)).toBe(
      join(root, "index.html"),
    );
  });
});

describe("originOf", () => {
  it.each([
    [APP_ENTRY_URL, APP_ORIGIN],
    ["http://localhost:5173/index.html", "http://localhost:5173"],
    ["https://example.com/a?b", "https://example.com"],
  ])("returns the origin of %s", (url, origin) => {
    expect(originOf(url)).toBe(origin);
  });

  it.each(["", "not a url", "about:blank", "data:text/html,hi"])(
    "returns null for %j, which has no host",
    (url) => {
      expect(originOf(url)).toBeNull();
    },
  );
});

describe("isTrustedSender", () => {
  const mainFrame = { url: APP_ENTRY_URL };
  const allowed = [APP_ORIGIN];

  it("trusts the main frame on an allowed origin", () => {
    expect(isTrustedSender(mainFrame, mainFrame, allowed)).toBe(true);
  });

  it("refuses a sender whose frame is gone", () => {
    expect(isTrustedSender(null, mainFrame, allowed)).toBe(false);
  });

  it("refuses a frame other than the main frame, even on the app origin", () => {
    expect(isTrustedSender({ url: APP_ENTRY_URL }, mainFrame, allowed)).toBe(
      false,
    );
  });

  it("refuses the main frame once it shows another origin", () => {
    const navigated = { url: "https://example.com/" };

    expect(isTrustedSender(navigated, navigated, allowed)).toBe(false);
  });
});

describe("createMainWindow", () => {
  class FakeWindow {
    constructor(readonly options: BrowserWindowConstructorOptions) {}
  }

  it("passes the S1 web preferences to the window constructor unchanged", () => {
    const window = createMainWindow(FakeWindow, {
      preloadPath: "preload.cjs",
      isPackaged: true,
      isDark: true,
    });

    expect(window.options.webPreferences).toEqual(
      buildWebPreferences({ preloadPath: "preload.cjs", isPackaged: true }),
    );
  });

  it("creates a hidden window with the app title and the minimum size from 05-UI §4", () => {
    const window = createMainWindow(FakeWindow, {
      preloadPath: "p.cjs",
      isPackaged: false,
      isDark: false,
    });

    expect(window.options).toMatchObject({
      title: "Claude Code App",
      minWidth: 720,
      minHeight: 520,
      show: false,
    });
  });

  it.each([
    [true, "#191919"],
    [false, "#faf9f5"],
  ])("paints its own top row, dark: %s (05-UI §4)", (isDark, color) => {
    const window = createMainWindow(FakeWindow, {
      preloadPath: "p.cjs",
      isPackaged: false,
      isDark,
    });

    expect(window.options).toMatchObject({
      backgroundColor: color,
      titleBarStyle: "hidden",
      titleBarOverlay: { color, height: 43 },
    });
  });
});

describe("applyNavigationGuards (S4)", () => {
  it("cancels navigation and redirects and opens no window", () => {
    const listeners = new Map<
      string,
      (event: { preventDefault(): void }) => void
    >();
    let openHandler: (() => { action: "deny" }) | undefined;
    applyNavigationGuards({
      on: (name, listener) => listeners.set(name, listener),
      setWindowOpenHandler: (handler) => {
        openHandler = handler;
      },
    });

    for (const name of ["will-navigate", "will-redirect"]) {
      let isPrevented = false;
      listeners.get(name)?.({
        preventDefault: () => {
          isPrevented = true;
        },
      });
      expect(isPrevented, name).toBe(true);
    }
    expect(openHandler?.()).toEqual({ action: "deny" });
  });
});

describe("applyPermissionDenials (S5)", () => {
  it("refuses every request and every check", () => {
    let request:
      | ((a: unknown, b: unknown, reply: (granted: boolean) => void) => void)
      | undefined;
    let check: (() => boolean) | undefined;
    applyPermissionDenials({
      setPermissionRequestHandler: (handler) => {
        request = handler;
      },
      setPermissionCheckHandler: (handler) => {
        check = handler;
      },
    });
    const answers: boolean[] = [];

    request?.(null, "media", (granted) => answers.push(granted));

    expect(answers).toEqual([false]);
    expect(check?.()).toBe(false);
  });
});
