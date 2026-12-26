import {
  linkSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTerminalSessions } from "../../../../src/main/claude/terminal-sessions";

// Made by hand, never copied from a real session: the repository is public.
const ID = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

let root = "";
let project = "";

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "sessions-"));
  project = join(root, "projects", "C--work");
  mkdirSync(project, { recursive: true });
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

let count = 0;
const line = (value: Record<string, unknown>) => {
  count += 1;
  return {
    uuid: `u${String(count)}`,
    parentUuid: count === 1 ? null : `u${String(count - 1)}`,
    timestamp: `2026-12-01T10:00:${String(count).padStart(2, "0")}.000Z`,
    cwd: "C:\\work",
    entrypoint: "cli",
    ...value,
  };
};
const typed = (text: unknown, extra: Record<string, unknown> = {}) =>
  line({
    type: "user",
    origin: { kind: "human" },
    message: { role: "user", content: text },
    ...extra,
  });
const said = (...content: unknown[]) =>
  line({ type: "assistant", message: { id: "m1", content } });
const text = (value: string) => ({ type: "text", text: value });

const write = (lines: unknown[], id = ID) => {
  writeFileSync(
    join(project, `${id}.jsonl`),
    lines
      .map((each) => (typeof each === "string" ? each : JSON.stringify(each)))
      .join("\n"),
  );
};
const sessions = () => createTerminalSessions(root);
const listed = async () => {
  const found = await sessions().list();
  if (!found.ok) throw new Error(found.error.message);
  return found.value;
};
const events = async () => {
  const read = await sessions().read(ID);
  if (!read.ok) throw new Error(read.error.message);
  return read.value.events;
};
const kinds = async () =>
  (await events()).map((event) =>
    event.kind === "user_message" || event.kind === "assistant_text"
      ? `${event.kind}:${event.text}`
      : event.kind === "turn_end"
        ? `end:${event.outcome}`
        : event.kind,
  );

beforeEach(() => {
  count = 0;
});

describe("listing terminal sessions (F34, S46)", () => {
  it("gives the title Claude Code gave, else the first message, else none", async () => {
    write([typed("first words"), { type: "ai-title", aiTitle: "A title" }]);
    write([typed("  only   words  ".padEnd(80, "x"))], OTHER);

    const found = await listed();

    expect(found.map((each) => each.title).sort()).toEqual([
      "A title",
      `only words ${"x".repeat(80)}`.slice(0, 50),
    ]);
    expect(found[0]?.folder).toBe("C:\\work");
  });

  it("leaves out a session with only commands in it", async () => {
    write([
      line({
        type: "user",
        message: { content: "<command-name>/model</command-name>" },
      }),
    ]);

    expect(await listed()).toEqual([]);
  });

  it("leaves out sessions started by programs, this app's among them", async () => {
    write([typed("hi", { entrypoint: "sdk-cli" })]);

    expect(await listed()).toEqual([]);
  });

  it("names an unfinished session Untitled", async () => {
    write([said(text("hello"))]);

    expect((await listed())[0]?.title).toBe("Untitled session");
  });

  it("opens only session files at projects\\<folder>\\<uuid>.jsonl", async () => {
    writeFileSync(join(project, "notes.jsonl"), JSON.stringify(typed("a")));
    writeFileSync(join(project, `${OTHER}.json`), JSON.stringify(typed("b")));
    writeFileSync(join(root, "projects", `${ID}.jsonl`), "{}");

    expect(await listed()).toEqual([]);
    expect((await sessions().read("..\\..\\secret")).ok).toBe(false);
  });

  it("refuses a file with a second hard link", async () => {
    write([typed("hi")]);
    linkSync(join(project, `${ID}.jsonl`), join(root, "copy.jsonl"));

    expect(await listed()).toEqual([]);
    expect((await sessions().read(ID)).ok).toBe(false);
  });

  it("refuses a project folder that is a link", async () => {
    const elsewhere = join(root, "elsewhere");
    mkdirSync(elsewhere);
    writeFileSync(
      join(elsewhere, `${OTHER}.jsonl`),
      JSON.stringify(typed("x")),
    );
    symlinkSync(elsewhere, join(root, "projects", "linked"), "junction");

    expect(await listed()).toEqual([]);
  });

  it("has nothing where there is no projects folder, and reads no network folder", async () => {
    rmSync(join(root, "projects"), { recursive: true });

    expect(await listed()).toEqual([]);
    expect((await createTerminalSessions("\\\\server\\share").list()).ok).toBe(
      false,
    );
  });
});

describe("reading a terminal session (F34)", () => {
  it("turns what was typed, said and done into the app's events", async () => {
    write([
      typed("list it"),
      said({ type: "thinking", thinking: "hm" }),
      said({
        type: "tool_use",
        id: "t1",
        name: "Bash",
        input: { command: "ls" },
      }),
      line({
        type: "user",
        message: {
          content: [
            { type: "tool_result", tool_use_id: "t1", content: "a.txt" },
          ],
        },
      }),
      said(text("Done.")),
      typed("thanks"),
    ]);

    expect(await kinds()).toEqual([
      "user_message:list it",
      "thinking",
      "tool_call",
      "tool_result",
      "assistant_text:Done.",
      "end:done",
      "user_message:thanks",
      "end:done",
    ]);
  });

  it("leaves out what Claude Code added, sub-agents and broken lines", async () => {
    write([
      typed("hi"),
      "{ cut",
      line({ type: "user", message: { content: "<system-reminder>x" } }),
      line({
        type: "user",
        isMeta: true,
        origin: { kind: "human" },
        message: { content: "meta" },
      }),
      line({
        type: "user",
        isCompactSummary: true,
        message: { content: "summary" },
      }),
      { ...said(text("inner")), isSidechain: true },
      { type: "api-request-blob", data: "x" },
      said(text("Hello.")),
    ]);

    expect(await kinds()).toEqual([
      "user_message:hi",
      "assistant_text:Hello.",
      "end:done",
    ]);
  });

  it("leaves out a rewound prompt with what followed it, and keeps what was before a compaction", async () => {
    const first = typed("kept");
    const reply = said(text("one"));
    const wrong = typed("rewound", { parentUuid: reply.uuid });
    const lost = said(text("never"));
    const again = typed("again", { parentUuid: reply.uuid });
    const boundary = line({
      type: "system",
      subtype: "compact_boundary",
      parentUuid: null,
    });
    write([first, reply, wrong, lost, again, boundary, typed("after")]);

    expect(await kinds()).toEqual([
      "user_message:kept",
      "assistant_text:one",
      "end:done",
      "user_message:again",
      "user_message:after",
      "end:done",
    ]);
  });

  it("shows a command as typed, a picture as a chip and a stop as stopped", async () => {
    write([
      typed(
        "<command-message>review</command-message>\n<command-name>/review</command-name>\n<command-args>the diff</command-args>",
      ),
      typed([
        { type: "image", source: { type: "base64", data: "AAAA" } },
        text("look"),
      ]),
      line({
        type: "user",
        message: { content: [text("[Request interrupted by user]")] },
      }),
    ]);

    const read = await events();

    expect(read[0]).toMatchObject({ text: "/review the diff" });
    expect(read[1]).toMatchObject({
      text: "look",
      attachments: [{ kind: "image", name: "image" }],
    });
    expect(read.at(-1)).toEqual({ kind: "turn_end", outcome: "stopped" });
  });

  it("keeps hostile text as text, and never makes a request of an old permission", async () => {
    write([
      typed("<script>alert(1)</script> [x](javascript:alert(1))"),
      line({ type: "control_request", request: { subtype: "can_use_tool" } }),
    ]);

    expect((await events()).map((event) => event.kind)).toEqual([
      "user_message",
      "turn_end",
    ]);
  });

  it("says when it was first and last used, and how large the file is", async () => {
    write([typed("a"), said(text("b"))]);

    const read = await sessions().read(ID);

    expect(read.ok && read.value).toMatchObject({
      firstAt: "2026-12-01T10:00:01.000Z",
      lastAt: "2026-12-01T10:00:02.000Z",
    });
    expect(await sessions().stamp(ID)).toMatchObject({
      size: read.ok ? read.value.size : 0,
    });
    expect(await sessions().stamp(OTHER)).toBeNull();
  });

  it("refuses a file over the limit and changes no file", async () => {
    write([typed("a")]);
    const small = createTerminalSessions(root, { maxBytes: 10 });

    const read = await small.read(ID);

    expect(read).toMatchObject({
      ok: false,
      error: { code: "ATTACHMENT_TOO_LARGE" },
    });
    const found = await small.list();
    expect(found.ok && found.value[0]?.isTooLarge).toBe(true);
  });
});
