/**
 * Contract test: Anthropic's skills source through the app's own modules and the real
 * claude.exe (F40). It downloads the source into a throwaway Claude Code folder, so the
 * user's own setup is not touched. No model is called.
 */
import { existsSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { createCommandRunner } from "../../src/main/claude/inventory";
import { createClaudeLocator } from "../../src/main/claude/locate";
import { createSkillSource } from "../../src/main/claude/skill-source";
import { createGitFinder } from "../../src/main/platform/find-git";
import { SkillsService } from "../../src/main/services/skills-service";
import { FileSkillsStore } from "../../src/main/store/skills-store";
import { FakeLogger } from "../fakes/fake-logger";
import { FakeDialogs } from "../fakes/fake-ports";

const folder = realpathSync.native(mkdtempSync(join(tmpdir(), "skills-")));
const env = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !/^(CLAUDE|ANTHROPIC)/i.test(name),
    ),
  ),
  CLAUDE_CONFIG_DIR: join(folder, "config"),
};
const source = createSkillSource({
  locator: createClaudeLocator({ env, cwd: process.cwd() }),
  workspace: { ensure: () => Promise.resolve({ ok: true, value: folder }) },
  command: createCommandRunner(env),
  readText: (path) => readFile(path, "utf8"),
  listFolder: (path) => readdir(path),
});

afterAll(async () => {
  await source.dispose();
  rmSync(folder, { recursive: true, force: true });
});

describe("Anthropic's skills, for real", () => {
  it("adds the source, installs every group and updates them", async () => {
    let now = Date.now();
    const store = new FileSkillsStore(join(folder, "skills.json"));
    const dialogs = new FakeDialogs();
    const logger = new FakeLogger();
    const service = new SkillsService({
      source,
      store,
      dialogs,
      logger,
      clock: { now: () => new Date(now) },
      hasGit: createGitFinder(env, existsSync),
      onChanged: () => Promise.resolve(),
    });

    const set = await service.setUp();
    if (!set.ok) throw new Error(set.error.code);
    const { groups } = set.value;
    expect(groups.map((each) => each.name)).toContain("document-skills");
    expect(groups.every((each) => each.isInstalled && each.isPlain)).toBe(true);
    expect(dialogs.asked[0]).toContain("document-skills");

    now += 25 * 60 * 60 * 1000;
    await service.update();
    expect((await store.get()).updatedAt).toBe(new Date(now).toISOString());
  }, 600_000);
});
