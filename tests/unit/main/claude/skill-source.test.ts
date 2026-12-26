import { describe, expect, it } from "vitest";
import { createSkillSource } from "../../../../src/main/claude/skill-source";
import { FakeLocator, FakeWorkspace } from "../../../fakes/fake-ports";

const MARKET = {
  name: "anthropic-agent-skills",
  source: "github",
  repo: "anthropics/skills",
  installLocation: process.cwd(),
};
const entry = (name: string, extra: Record<string, unknown> = {}) => ({
  name,
  description: `About ${name}`,
  source: "./",
  strict: false,
  skills: ["./skills/a"],
  ...extra,
});

function setup(
  options: {
    markets?: unknown;
    plugins?: unknown[];
    installed?: unknown[];
    update?: string;
    files?: string[];
    skill?: string;
    unlisted?: string;
  } = {},
) {
  const calls: string[] = [];
  const source = createSkillSource({
    locator: new FakeLocator(),
    workspace: new FakeWorkspace(),
    command: (_executable, args) => {
      const line = args.join(" ");
      calls.push(line);
      if (line.startsWith("plugin marketplace list")) {
        return Promise.resolve(JSON.stringify(options.markets ?? [MARKET]));
      }
      if (line.startsWith("plugin list")) {
        return Promise.resolve(JSON.stringify(options.installed ?? []));
      }
      return Promise.resolve(options.update ?? "");
    },
    readText: (path) =>
      Promise.resolve(
        path.endsWith("SKILL.md")
          ? ((path.includes("unlisted") ? options.unlisted : options.skill) ??
              "---\nname: a\n---\nText")
          : JSON.stringify({ plugins: options.plugins ?? [entry("docs")] }),
      ),
    listFolder: (path) =>
      Promise.resolve(
        path.endsWith(".claude-plugin")
          ? ["marketplace.json"]
          : path.endsWith("skills")
            ? ["a", "unlisted"]
            : (options.files ?? [".claude-plugin", "skills", "README.md"]),
      ),
  });
  return { source, calls };
}

const read = async (options: Parameters<typeof setup>[0]) => {
  const result = await setup(options).source.read();
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
};

describe("Anthropic's skills source (F40)", () => {
  it("says it is not added when Claude Code does not list it", async () => {
    expect(await read({ markets: [] })).toEqual({
      isAdded: false,
      groups: [],
    });
  });

  it("lists its groups and which are installed for the user", async () => {
    const { groups } = await read({
      plugins: [entry("docs"), entry("art")],
      installed: [
        {
          id: "docs@anthropic-agent-skills",
          version: "1",
          enabled: true,
          scope: "user",
        },
        {
          id: "art@anthropic-agent-skills",
          version: "1",
          enabled: true,
          scope: "project",
        },
      ],
    });

    expect(groups).toMatchObject([
      { name: "docs", isInstalled: true, isPlain: true },
      { name: "art", isInstalled: false, isPlain: true },
    ]);
  });

  it.each([
    ["hooks", { hooks: {} }],
    ["servers", { mcpServers: {} }],
    ["an unknown key", { somethingNew: true }],
    ["another root", { source: { source: "url", url: "https://x.test" } }],
  ])("does not take a group with %s as plain (S48)", async (_name, extra) => {
    const { groups } = await read({ plugins: [entry("docs", extra)] });

    expect(groups[0]?.isPlain).toBe(false);
  });

  it.each(["hooks", ".mcp.json", ".lsp.json", "commands", "agents", "bin"])(
    "takes no group as plain while the repository holds %s (S48)",
    async (file) => {
      const { groups } = await read({ files: ["skills", file] });

      expect(groups[0]?.isPlain).toBe(false);
    },
  );

  it.each([
    ["hooks in its header", "---\nname: a\nhooks:\n  x: 1\n---\nText"],
    ["tools in its header", "---\nallowed-tools: Bash\n---\nText"],
    ["a command in its text", "---\nname: a\n---\nNow: !`whoami`"],
    ["a command and no header", "# a\n\nNow: !`whoami`"],
    ["a quoted key", '---\n"allowed-tools": Bash\n---\nText'],
    ["a header in one line", "---\n{name: a, hooks: {}}\n---\nText"],
    ["a key after a lone return", "---\nname: a\rhooks: {}\n---\nText"],
    ["a command after arguments", "---\nname: a\n---\n$ARGUMENTS!`whoami`"],
    ["a command after a number", "---\nname: a\n---\n$1!`whoami`"],
    ["a command around arguments", "---\nname: a\n---\n!$ARGUMENTS`whoami`"],
    ["a command after a letter", "---\nname: a\n---\nx!`whoami`"],
    ["a command that looks like an error", "---\nname: a\n---\n!`#A!`"],
    [
      "a fence split by arguments",
      "---\nname: a\n---\n```$ARGUMENTS!\nwhoami\n```",
    ],
    ["backticks split by a number", "---\nname: a\n---\n``$0`!\nwhoami\n```"],
    [
      "a block behind an error name",
      "---\nname: a\n---\n`#A?```!\nwhoami\n```",
    ],
    ["a command closing an error name", "---\nname: a\n---\n`#A!`whoami`"],
    [
      "a command after a known error name",
      "---\nname: a\n---\n`#VALUE!` whoami `",
    ],
    [
      "a placeholder inside another",
      "---\nname: a\n---\n```$$1ARGUMENTS!\nwhoami\n```",
    ],
    [
      "braces that form a placeholder",
      "---\nname: a\n---\n```$${x}ARGUMENTS!\nwhoami\n```",
    ],
    ["braces around a fence", "---\nname: a\n---\n${ ``$1`! }\nwhoami"],
    [
      "a dotted placeholder",
      "---\nname: a\n---\n```${user_config.x}!\nwhoami\n```",
    ],
    ["no header at all", "# a\n\nText"],
    ["an unknown key", "---\nname: a\nmodel: x\n---\nText"],
    ["an indented header", "---\n  name: a\n  hooks: {}\n---\nText"],
    ["an unfinished header", "---\nname: a\nText"],
    ["a command over two lines", "---\nname: a\n---\n!`who\nami`"],
    ["a fence in a list", "---\nname: a\n---\n- ```!\n  whoami\n  ```"],
    ["an indented fence", "---\nname: a\n---\n  ```!\nwhoami\n```"],
  ])("does not take a skill with %s as plain (S48)", async (_name, skill) => {
    const { groups } = await read({ skill });

    expect(groups[0]?.isPlain).toBe(false);
  });

  it("takes an error name in a span of code as text", async () => {
    const { groups } = await read({
      skill: "---\nname: a\n---\nIt says `#VALUE!` then.",
    });

    expect(groups[0]?.isPlain).toBe(true);
  });

  it("checks a skill no group lists too (S48)", async () => {
    const { groups } = await read({ unlisted: "---\nhooks: {}\n---\n" });

    expect(groups[0]?.isPlain).toBe(false);
  });

  it("does not take a group that lists no skill as plain (S48)", async () => {
    const { groups } = await read({ plugins: [entry("docs", { skills: [] })] });

    expect(groups[0]?.isPlain).toBe(false);
  });

  it.each([
    ["another repository", { ...MARKET, repo: "someone/skills" }],
    ["another kind of source", { ...MARKET, source: "directory" }],
  ])("refuses the name from %s", async (_name, market) => {
    const result = await setup({ markets: [market] }).source.read();

    expect(result.ok).toBe(false);
  });

  it("refuses a group name that could read as a flag", async () => {
    const result = await setup({ plugins: [entry("--x")] }).source.read();

    expect(result.ok).toBe(false);
  });

  it("adds, refreshes and installs with fixed arguments", async () => {
    const { source, calls } = setup();

    await source.add();
    await source.refresh();
    await source.install("docs@anthropic-agent-skills");

    expect(calls).toEqual([
      "plugin marketplace add anthropics/skills --scope user",
      "plugin marketplace update anthropic-agent-skills",
      "plugin install docs@anthropic-agent-skills --scope user",
    ]);
  });

  it.each([
    ["up_to_date", false],
    ["updated", true],
  ])("reads the update outcome %s", async (updateOutcome, isChanged) => {
    const { source } = setup({
      update: `progress\n${JSON.stringify({ updateOutcome })}\n`,
    });

    expect(await source.update("docs@anthropic-agent-skills")).toEqual({
      ok: true,
      value: isChanged,
    });
  });
});
