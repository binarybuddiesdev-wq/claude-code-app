import { delimiter, join } from "node:path";
import { describe, expect, it } from "vitest";
import { createGitFinder } from "../../../../src/main/platform/find-git";

describe("finding Git (F40)", () => {
  const env = { Path: ["C:\\a", "", "C:\\git\\cmd"].join(delimiter) };

  it("finds git.exe in a folder of the PATH", async () => {
    const wanted = join("C:\\git\\cmd", "git.exe");

    expect(await createGitFinder(env, (path) => path === wanted)()).toBe(true);
  });

  it("says no when none holds it, or there is no PATH", async () => {
    expect(await createGitFinder(env, () => false)()).toBe(false);
    expect(await createGitFinder({}, () => true)()).toBe(false);
  });
});
