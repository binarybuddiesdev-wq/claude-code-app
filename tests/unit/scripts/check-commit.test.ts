import { describe, expect, it } from "vitest";
import {
  pushedRange,
  unexplainedCode,
  unreviewedCode,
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

describe("unreviewedCode (CLAUDE.md rule 16)", () => {
  it("stops code without a security review line, documents or not", () => {
    expect(unreviewedCode(["src/a.ts", "README.md"], plain)).toEqual([
      "src/a.ts",
    ]);
  });

  it("accepts what was looked at and found, not an empty line", () => {
    const line = "Security-reviewed: fresh agent, no findings";

    expect(unreviewedCode(["src/a.ts"], `${plain}\n${line}\n`)).toEqual([]);
    expect(
      unreviewedCode(["src/a.ts"], `${plain}\nSecurity-reviewed: ok\n`),
    ).toEqual(["src/a.ts"]);
  });

  it.each([
    "pnpm-workspace.yaml",
    "pnpm-lock.yaml",
    "tsconfig.node.json",
    ".npmrc",
  ])("counts %s as code", (path) => {
    expect(unreviewedCode([path], plain)).toEqual([path]);
  });

  it("asks nothing of documents and tests", () => {
    expect(unreviewedCode(["README.md", "tests/a.test.ts"], plain)).toEqual([]);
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
