import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createClaudeLocator } from "../../../../src/main/claude/locate";

let root: string;
beforeEach(() => {
  // Resolved, because the locator returns resolved paths and temp can be an 8.3 name.
  root = realpathSync.native(mkdtempSync(join(tmpdir(), "locate-")));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function install(...folders: string[]): string {
  const folder = join(root, ...folders);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "claude.exe"), "");
  return join(folder, "claude.exe");
}

const version = () => Promise.resolve("2.1.355 (Claude Code)\n");

describe("createClaudeLocator", () => {
  it("prefers the install under the user profile", async () => {
    const home = install("home", ".local", "bin");
    install("onpath");
    const locator = createClaudeLocator({
      env: { USERPROFILE: join(root, "home"), PATH: join(root, "onpath") },
      cwd: root,
      readVersion: version,
    });

    expect(await locator.locate()).toEqual({
      ok: true,
      value: { path: home, version: "2.1.355" },
    });
  });

  it("finds it in a quoted PATH folder, whatever the case of the variable", async () => {
    const found = install("on path");
    const locator = createClaudeLocator({
      env: {
        Path: [join(root, "missing"), `"${join(root, "on path")}"`].join(
          delimiter,
        ),
      },
      cwd: root,
      readVersion: version,
    });

    expect(await locator.locate()).toMatchObject({
      ok: true,
      value: { path: found },
    });
  });

  it("never takes one from the current directory or a relative PATH entry (S19)", async () => {
    install("project");
    const locator = createClaudeLocator({
      env: {
        PATH: [".", "project", join(root, "project")].join(delimiter),
      },
      cwd: join(root, "project"),
      readVersion: version,
    });

    expect(await locator.locate()).toMatchObject({
      ok: false,
      error: { code: "CLAUDE_NOT_FOUND" },
    });
  });

  it("recognises the current directory whatever its case (S19)", async () => {
    install("project");
    const locator = createClaudeLocator({
      env: { PATH: join(root, "project").toUpperCase() },
      cwd: join(root, "project"),
      readVersion: version,
    });

    expect((await locator.locate()).ok).toBe(false);
  });

  it("ignores a PATH entry with no drive, which depends on the current drive (S19)", async () => {
    install("bin");
    const locator = createClaudeLocator({
      env: { PATH: join(root, "bin").slice(2) },
      cwd: process.cwd(),
      readVersion: version,
    });

    expect((await locator.locate()).ok).toBe(false);
  });

  it.each(["tools", "..tools"])(
    "never runs one inside the chat's folder, here in %s (S19)",
    async (folder) => {
      install("project", folder);
      const ran: string[] = [];
      const locator = createClaudeLocator({
        env: { PATH: join(root, "project", folder) },
        cwd: root,
        readVersion: (path) => {
          ran.push(path);
          return version();
        },
      });

      expect(await locator.locate(join(root, "project"))).toMatchObject({
        ok: false,
        error: { code: "FOLDER_NOT_TRUSTED" },
      });
      expect(ran).toEqual([]);
    },
  );

  it("sees through a link that leads into the chat's folder (S19)", async () => {
    install("project", "bin");
    symlinkSync(join(root, "project", "bin"), join(root, "link"), "junction");
    const locator = createClaudeLocator({
      env: { PATH: join(root, "link") },
      cwd: root,
      readVersion: version,
    });

    expect((await locator.locate(join(root, "project"))).ok).toBe(false);
  });

  it("never runs one found through a link inside the chat's folder (S19)", async () => {
    install("outside");
    mkdirSync(join(root, "project"));
    symlinkSync(
      join(root, "outside"),
      join(root, "project", "bin"),
      "junction",
    );
    const locator = createClaudeLocator({
      env: { PATH: join(root, "project", "bin") },
      cwd: root,
      readVersion: version,
    });

    expect((await locator.locate(join(root, "project"))).ok).toBe(false);
  });

  it("never runs one found through a link that is the current directory (S19)", async () => {
    install("outside");
    symlinkSync(join(root, "outside"), join(root, "current"), "junction");
    const locator = createClaudeLocator({
      env: { PATH: join(root, "current") },
      cwd: join(root, "current"),
      readVersion: version,
    });

    expect((await locator.locate()).ok).toBe(false);
  });

  it("takes the next install when the first is inside the chat's folder", async () => {
    install("project");
    const outside = install("outside");
    const locator = createClaudeLocator({
      env: {
        PATH: [join(root, "project"), join(root, "outside")].join(delimiter),
      },
      cwd: root,
      readVersion: version,
    });

    expect(await locator.locate(join(root, "project"))).toMatchObject({
      ok: true,
      value: { path: outside },
    });
  });

  it("ignores a folder that is named claude.exe", async () => {
    mkdirSync(join(root, "bin", "claude.exe"), { recursive: true });
    const locator = createClaudeLocator({
      env: { PATH: join(root, "bin") },
      cwd: root,
      readVersion: version,
    });

    expect((await locator.locate()).ok).toBe(false);
  });

  it("reports CLAUDE_NOT_FOUND when the version cannot be read", async () => {
    install("bin");
    const env = { PATH: join(root, "bin") };
    const failing = createClaudeLocator({
      env,
      cwd: root,
      readVersion: () => Promise.reject(new Error("boom")),
    });
    const garbled = createClaudeLocator({
      env,
      cwd: root,
      readVersion: () => Promise.resolve("nonsense"),
    });

    for (const locator of [failing, garbled]) {
      expect(await locator.locate()).toMatchObject({
        ok: false,
        error: { code: "CLAUDE_NOT_FOUND" },
      });
    }
  });

  it("runs the found file for its version by default", async () => {
    install("bin");
    const locator = createClaudeLocator({
      env: { PATH: join(root, "bin") },
      cwd: root,
    });

    // The empty file cannot run, so the default reader fails.
    expect((await locator.locate()).ok).toBe(false);
  });
});

describe("the version of a claude.exe (02 §3)", () => {
  function counted() {
    const file = install("home", ".local", "bin");
    let asked = 0;
    const locator = createClaudeLocator({
      env: { USERPROFILE: join(root, "home") },
      cwd: root,
      readVersion: () => {
        asked += 1;
        return version();
      },
    });
    return { file, locator, asked: () => asked };
  }

  it("is asked for once while the file stays the same", async () => {
    const { locator, asked } = counted();

    await locator.locate();
    await locator.locate();

    expect(asked()).toBe(1);
  });

  it("is asked for again once the file changes, as after an update", async () => {
    const { file, locator, asked } = counted();
    await locator.locate();
    writeFileSync(file, "newer");

    await locator.locate();

    expect(asked()).toBe(2);
  });
});
