import { describe, expect, it } from "vitest";
import { chatMarkdown } from "../../../../src/main/services/chat-markdown";

const said = (text: string) => ({ kind: "user_message" as const, text });
const reply = (text: string, messageId = "m1") => ({
  kind: "assistant_text" as const,
  messageId,
  text,
});

describe("a chat as markdown (F43)", () => {
  it("has the title, who said what, and file names", () => {
    const text = chatMarkdown("Tea\ntime", [
      {
        ...said("How hot?"),
        attachments: [
          { attachmentId: "a", name: "kettle.pdf", size: 1, kind: "file" },
        ],
      },
      { kind: "thinking", text: "private reasoning" },
      { kind: "assistant_text_delta", messageId: "m1", text: "Ab" },
      reply("About 80."),
      reply("Not boiling.", "m2"),
      {
        kind: "tool_call",
        toolUseId: "t",
        toolName: "Bash",
        input: { command: "secret-command" },
      },
      said("Thanks"),
    ]);

    expect(text).toBe(
      "# Tea time\n\n## You\n\nHow hot?\n\nAttached: kettle.pdf\n\n" +
        "## Claude\n\nAbout 80.\n\nNot boiling.\n\n## You\n\nThanks\n",
    );
  });

  it("keeps the words of a reply that was stopped before it was whole", () => {
    const text = chatMarkdown("One", [
      { kind: "assistant_text_delta", messageId: "m1", text: "Half " },
      { kind: "assistant_text_delta", messageId: "m1", text: "done" },
    ]);

    expect(text).toContain("## Claude\n\nHalf done\n");
  });

  // Each of these got past telling code apart from text.
  it.each([
    ["an image and a reference to one", "![x](https://e.test/a) ![y][ref]"],
    ["tags", "<img src=x> <IFRAME src=x> <td background=x> <area href=x>"],
    ["a style", '<div style="background-image:url(https://e.test/a)">'],
    ["a fence on a list line", "- ```\n  code\n  ```\n![x](https://e.test/a)"],
    ["a fence left by its list item", "- a\n\n  ```\n  b\n\n![x](u)"],
    ["a fence inside HTML", "<div>\n```\n\n![x](u)"],
    ["a closed code block", "```\n<img src=x>\n```"],
    ["a comment and a declaration", "<!-- a --> <!X> <?php ?>"],
  ])("leaves nothing to load after %s (S11)", (_, hostile) => {
    const text = chatMarkdown(`~~~ ${hostile}`, [
      {
        ...said("```"),
        attachments: [
          { attachmentId: "a", name: "![n](u)", size: 1, kind: "file" },
        ],
      },
      reply(hostile),
    ]);

    expect(text).not.toMatch(/!\[|<[A-Za-z/!?]/);
  });

  it("leaves ordinary comparisons and words alone", () => {
    const text = chatMarkdown("One", [reply("if a < b && c <= d! [ok]")]);

    expect(text).toContain("if a < b && c <= d! [ok]");
  });
});
