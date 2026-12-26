import { describe, expect, it } from "vitest";
import { notesFor, releaseProblems } from "../../../scripts/check-release.mjs";

const changelog = [
  "# Changelog",
  "## [Unreleased]",
  "- not yet",
  "## [1.2.0] - 2027-01-05",
  "### Added",
  "- a thing",
  "## [1.1.0] - 2026-12-30",
  "- an older thing",
].join("\r\n");
const fine = { tag: "v1.2.0", version: "1.2.0", changelog };

describe("releaseProblems", () => {
  it("accepts a tag, version and changelog that agree", () => {
    expect(releaseProblems(fine)).toEqual([]);
  });

  it("refuses a tag that is not the version", () => {
    expect(releaseProblems({ ...fine, tag: "v1.3.0" })).toEqual([
      "the tag v1.3.0 is not v1.2.0, the version in package.json",
    ]);
  });

  it.each(["0.0.0", "1.2", "1.2.0-beta", "1.2.0; echo"])(
    "refuses the version %s",
    (version) => {
      expect(
        releaseProblems({ ...fine, tag: `v${version}`, version }),
      ).toContain(`${version} is not a version to release`);
    },
  );

  it("refuses a version the changelog does not describe", () => {
    expect(
      releaseProblems({ ...fine, tag: "v1.2.1", version: "1.2.1" }),
    ).toEqual(["CHANGELOG.md has nothing under [1.2.1]"]);
  });
});

describe("notesFor", () => {
  it("takes only that version's entries", () => {
    expect(notesFor(changelog, "1.2.0")).toBe("### Added\n- a thing");
  });

  it("is empty for a version with a heading and no entries", () => {
    expect(notesFor("## [2.0.0]\n\n## [1.0.0]\n- x", "2.0.0")).toBe("");
  });
});
