import { mkdir, mkdtemp, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createSetupStamp } from "../../../../src/main/claude/setup-stamp";

async function setup() {
  const home = await mkdtemp(join(tmpdir(), "setup-"));
  const config = join(home, ".claude");
  await mkdir(join(config, "plugins"), { recursive: true });
  await mkdir(join(config, "skills"));
  await writeFile(join(config, "settings.json"), "{}");
  await writeFile(join(config, "plugins", "installed_plugins.json"), "{}");
  return { config, stamp: createSetupStamp({}, home) };
}

const later = new Date("2030-01-01T00:00:00Z");

describe("the setup stamp (02 §3)", () => {
  it("stays the same while nothing changes", async () => {
    const { stamp } = await setup();

    expect(await stamp.read()).toBe(await stamp.read());
  });

  it.each([
    "settings.json",
    join("plugins", "installed_plugins.json"),
    "skills",
  ])("changes when %s is changed", async (name) => {
    const { config, stamp } = await setup();
    const before = await stamp.read();

    await utimes(join(config, name), later, later);

    expect(await stamp.read()).not.toBe(before);
  });

  it("changes when a watched file goes", async () => {
    const { config, stamp } = await setup();
    const before = await stamp.read();

    await rm(join(config, "settings.json"));

    expect(await stamp.read()).not.toBe(before);
  });

  it("ignores the marketplace register, which is rewritten by itself", async () => {
    const { config, stamp } = await setup();
    const before = await stamp.read();

    await writeFile(join(config, "plugins", "known_marketplaces.json"), "{}");

    expect(await stamp.read()).toBe(before);
  });

  it("follows the folder Claude Code was told to use", async () => {
    const { config } = await setup();
    const elsewhere = createSetupStamp(
      { CLAUDE_CONFIG_DIR: config },
      "nowhere",
    );
    const nothing = createSetupStamp({}, "nowhere");

    expect(await elsewhere.read()).not.toBe(await nothing.read());
  });
});
