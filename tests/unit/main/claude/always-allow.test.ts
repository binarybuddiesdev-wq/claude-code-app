import { describe, expect, it } from "vitest";
import { sessionUpdates } from "../../../../src/main/claude/always-allow";

const rule = (toolName: string, ruleContent?: string) => ({
  type: "addRules",
  behavior: "allow",
  destination: "localSettings",
  rules: [{ toolName, ...(ruleContent === undefined ? {} : { ruleContent }) }],
});
const acceptEdits = { type: "setMode", mode: "acceptEdits" };
const page = { url: "https://Example.com:8443/a" };
const offered = (
  toolName: string,
  suggestion: unknown,
  input: Record<string, unknown> = page,
) => sessionUpdates(toolName, input, [suggestion]).length > 0;

describe("sessionUpdates grants no more than the card says (S27)", () => {
  it.each(["Edit", "Write", "NotebookEdit"])(
    "offers accept edits for %s, and no rule of its own",
    (tool) => {
      expect(offered(tool, acceptEdits)).toBe(true);
      expect(offered(tool, rule(tool))).toBe(false);
    },
  );

  it("offers a web page rule only for the domain being asked about", () => {
    const ok = rule("WebFetch", "domain:example.com");

    expect(offered("WebFetch", ok)).toBe(true);
    for (const bad of [
      rule("WebFetch"),
      rule("WebFetch", "domain:evil.test"),
      rule("WebFetch", "domain:*"),
      { ...ok, rules: [...ok.rules, { toolName: "WebFetch" }] },
      acceptEdits,
    ]) {
      expect(offered("WebFetch", bad)).toBe(false);
    }
    expect(offered("WebFetch", ok, { url: "not a url" })).toBe(false);
  });

  it.each(["*", "*.com", "a*.example.com"])(
    "never offers a wildcard host, %s",
    (domain) => {
      const input = { url: `https://${domain}/` };

      expect(
        offered("WebFetch", rule("WebFetch", `domain:${domain}`), input),
      ).toBe(false);
    },
  );

  it("offers web search only as a whole", () => {
    expect(offered("WebSearch", rule("WebSearch"))).toBe(true);
    expect(offered("WebSearch", acceptEdits)).toBe(false);
  });
});
