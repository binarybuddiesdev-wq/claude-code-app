import { describe, expect, it } from "vitest";
import {
  pushedRange,
  unexplainedCode,
} from "../../../scripts/check-commit.mjs";

const plain = "fix: something\n";

describe("unexplainedCode (CLAUDE.md rule 15)", () => {
  it.each(["src/main/index.ts", "scripts/a.mjs", "package.json"])(
    "stops %s committed with no document",
    (path) => {
      expect(unexplainedCode([path], plain)).toEqual([path]);
    },
  );

  it.each([
    "docs/07-CODE-DESIGN.md",
    ".claude/skills/release/SKILL.md",
    "CLAUDE.md",
    "README.md",
  ])("accepts code committed with %s", (document) => {
    expect(unexplainedCode(["src/a.ts", document], plain)).toEqual([]);
  });

  it("does not take the changelog for a document check", () => {
    expect(unexplainedCode(["src/a.ts", "CHANGELOG.md"], plain)).toHaveLength(
      1,
    );
  });

  it("accepts a stated reason, not an empty one", () => {
    const stated = `${plain}\nDocs-checked: a rename nothing describes\n`;

    expect(unexplainedCode(["src/a.ts"], stated)).toEqual([]);
    expect(
      unexplainedCode(["src/a.ts"], `${plain}\nDocs-checked: ok\n`),
    ).toEqual(["src/a.ts"]);
  });

  it("asks nothing of a commit without code", () => {
    expect(unexplainedCode(["tests/unit/a.test.ts"], plain)).toEqual([]);
  });
});

describe("pushedRange", () => {
  const none = "0".repeat(40);

  it("covers what the remote lacks", () => {
    expect(pushedRange("aaa", "bbb")).toEqual(["bbb..aaa"]);
  });

  it("covers a new branch, and nothing for a deleted one", () => {
    expect(pushedRange("aaa", none)).toEqual(["aaa", "--not", "--remotes"]);
    expect(pushedRange(none, "bbb")).toBeUndefined();
  });
});
