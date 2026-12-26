/**
 * Claude Code's own session files, read to import terminal sessions (F34, S46). The format
 * is internal to Claude Code and is known here and nowhere else (03 "Terminal sessions").
 * Nothing below the configuration folder is ever written.
 */
import { createReadStream } from "node:fs";
import { lstat, open, readdir } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { ChatEvent } from "../../shared/chat";
import { err, ok } from "../../shared/errors";
import type { TerminalSession, TerminalSessions } from "../ports";

const MAX_BYTES = 200 * 1024 * 1024;
/** How much of each end is read to list a session. */
const END_BYTES = 256 * 1024;
export const UNTITLED = "Untitled session";

const SessionId = z.uuid();
const Line = z.object({
  type: z.string(),
  uuid: z.string().optional(),
  parentUuid: z.string().nullish(),
  timestamp: z.string().optional(),
  cwd: z.string().optional(),
  entrypoint: z.string().optional(),
  aiTitle: z.string().optional(),
  isSidechain: z.boolean().optional(),
  isMeta: z.boolean().optional(),
  isCompactSummary: z.boolean().optional(),
  origin: z.object({ kind: z.string() }).optional(),
  message: z
    .object({
      id: z.string().optional(),
      content: z.union([z.string(), z.array(z.unknown())]),
    })
    .optional(),
});
type Line = z.infer<typeof Line>;

const Text = z.object({ type: z.literal("text"), text: z.string() });
const Thinking = z.object({
  type: z.literal("thinking"),
  thinking: z.string(),
});
const ToolUse = z.object({
  type: z.literal("tool_use"),
  id: z.string(),
  name: z.string(),
  input: z.record(z.string(), z.unknown()),
});
const ToolResult = z.object({
  type: z.literal("tool_result"),
  tool_use_id: z.string(),
  content: z.union([z.string(), z.array(z.unknown())]).optional(),
  is_error: z.boolean().optional(),
});
const Image = z.object({ type: z.literal("image") });

function parse(line: string): Line | undefined {
  try {
    return Line.safeParse(JSON.parse(line)).data;
  } catch {
    // A line cut short is dropped.
    return undefined;
  }
}

const blocksOf = (line: Line): readonly unknown[] => {
  const content = line.message?.content ?? [];
  return typeof content === "string"
    ? [{ type: "text", text: content }]
    : content;
};
const textOf = (blocks: readonly unknown[]) =>
  blocks.flatMap((block) => Text.safeParse(block).data?.text ?? []).join("\n");

const isOwn = (line: Line) =>
  line.isSidechain !== true &&
  line.isMeta !== true &&
  line.isCompactSummary !== true;
const isTyped = (line: Line) =>
  line.type === "user" && line.origin?.kind === "human" && isOwn(line);

/** A slash command is saved as tags; it is shown as it was typed. */
function asTyped(text: string): string {
  if (!text.startsWith("<command-")) return text;
  const tag = (name: string) =>
    new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(text)?.[1]?.trim() ?? "";
  return [tag("command-name"), tag("command-args")].join(" ").trim();
}

function userEvents(line: Line): ChatEvent[] {
  const blocks = blocksOf(line);
  const said = textOf(blocks);
  if (said.startsWith("[Request interrupted")) {
    return [{ kind: "turn_end", outcome: "stopped" }];
  }
  if (!isTyped(line)) {
    return blocks.flatMap((block): ChatEvent[] => {
      const result = ToolResult.safeParse(block).data;
      if (result === undefined) return [];
      const { content = "" } = result;
      return [
        {
          kind: "tool_result",
          toolUseId: result.tool_use_id,
          content: typeof content === "string" ? content : textOf(content),
          isError: result.is_error ?? false,
          denied: false,
        },
      ];
    });
  }
  const pictures = blocks
    .filter((block) => Image.safeParse(block).success)
    .map(() => ({
      attachmentId: randomUUID(),
      name: "image",
      kind: "image" as const,
      size: 0,
    }));
  return [
    {
      kind: "user_message",
      text: asTyped(said),
      ...(line.timestamp === undefined ? {} : { at: line.timestamp }),
      ...(pictures.length === 0 ? {} : { attachments: pictures }),
    },
  ];
}

function replyEvents(line: Line): ChatEvent[] {
  const at = line.timestamp === undefined ? {} : { at: line.timestamp };
  const messageId = line.message?.id ?? line.uuid ?? "";
  return blocksOf(line).flatMap((block): ChatEvent[] => {
    const text = Text.safeParse(block).data;
    if (text !== undefined) {
      return [{ kind: "assistant_text", messageId, text: text.text, ...at }];
    }
    const thinking = Thinking.safeParse(block).data;
    if (thinking !== undefined) {
      return thinking.thinking === ""
        ? []
        : [{ kind: "thinking", text: thinking.thinking }];
    }
    const tool = ToolUse.safeParse(block).data;
    return tool === undefined
      ? []
      : [
          {
            kind: "tool_call",
            toolUseId: tool.id,
            toolName: tool.name,
            input: tool.input,
          },
        ];
  });
}

function eventsOf(line: Line): ChatEvent[] {
  if (!isOwn(line)) return [];
  if (line.type === "user") return userEvents(line);
  return line.type === "assistant" ? replyEvents(line) : [];
}

interface Entry {
  readonly uuid: string | undefined;
  readonly events: readonly ChatEvent[];
  readonly at: string | undefined;
}

/**
 * When two typed prompts follow the same line, the earlier one was rewound: it goes, with
 * everything below it. Not walked back from the end, where a compaction breaks the chain.
 */
function withoutRewound(
  entries: readonly Entry[],
  parents: ReadonlyMap<string, string | null>,
  prompts: ReadonlyMap<string | null, readonly string[]>,
): readonly Entry[] {
  const rewound = new Set(
    [...prompts.values()].flatMap((same) => same.slice(0, -1)),
  );
  const known = new Map<string, boolean>();
  const isGone = (uuid: string): boolean => {
    const path: string[] = [];
    let next: string | null | undefined = uuid;
    let gone = false;
    // A loop, not recursion: a session can be tens of thousands of lines long.
    while (next !== null && next !== undefined && !path.includes(next)) {
      const before = known.get(next);
      if (before !== undefined || rewound.has(next)) {
        gone = before ?? true;
        break;
      }
      path.push(next);
      next = parents.get(next);
    }
    for (const each of path) known.set(each, gone);
    return gone || rewound.has(uuid);
  };
  return entries.filter(
    (entry) => entry.uuid === undefined || !isGone(entry.uuid),
  );
}

/** A `turn_end` before each message that follows a reply, and at the end. */
function withTurnEnds(events: readonly ChatEvent[]): ChatEvent[] {
  const out: ChatEvent[] = [];
  let isOpen = false;
  for (const event of events) {
    if (event.kind === "user_message" && isOpen) {
      out.push({ kind: "turn_end", outcome: "done" });
      isOpen = false;
    }
    out.push(event);
    if (event.kind === "turn_end") isOpen = false;
    else if (event.kind !== "user_message") isOpen = true;
  }
  const last = out.at(-1);
  if (last !== undefined && last.kind !== "turn_end") {
    out.push({ kind: "turn_end", outcome: "done" });
  }
  return out;
}

async function readLines(path: string): Promise<{
  events: ChatEvent[];
  firstAt: string | undefined;
  lastAt: string | undefined;
}> {
  const entries: Entry[] = [];
  const parents = new Map<string, string | null>();
  const prompts = new Map<string | null, string[]>();
  const input = createReadStream(path, "utf8");
  for await (const text of createInterface({ input, crlfDelay: Infinity })) {
    const line = parse(text);
    if (line === undefined) continue;
    const { uuid, parentUuid = null, timestamp } = line;
    if (uuid !== undefined) parents.set(uuid, parentUuid);
    if (uuid !== undefined && isTyped(line)) {
      prompts.set(parentUuid, [...(prompts.get(parentUuid) ?? []), uuid]);
    }
    const events = eventsOf(line);
    if (events.length > 0) entries.push({ uuid, events, at: timestamp });
  }
  const kept = withoutRewound(entries, parents, prompts);
  return {
    events: withTurnEnds(kept.flatMap((entry) => entry.events)),
    firstAt: kept.find((entry) => entry.at !== undefined)?.at,
    lastAt: kept.findLast((entry) => entry.at !== undefined)?.at,
  };
}

/** The first and last part of a file, as raw lines: parsing them all would be slow. */
async function ends(path: string, size: number) {
  const file = await open(path, "r");
  try {
    const part = async (from: number) => {
      const bytes = Buffer.alloc(Math.min(END_BYTES, size));
      const { bytesRead } = await file.read(bytes, 0, bytes.length, from);
      return bytes.toString("utf8", 0, bytesRead).split("\n");
    };
    const head = await part(0);
    const isStarted = head.some((line) => parse(line)?.entrypoint === "cli");
    // The end is only needed for a session that may be listed.
    return isStarted
      ? { head, tail: size <= END_BYTES ? head : await part(size - END_BYTES) }
      : undefined;
  } finally {
    await file.close();
  }
}

/** F8: the first 50 characters, on one line. */
const oneLine = (text: string) =>
  text.trim().replaceAll(/\s+/g, " ").slice(0, 50);

/** Undefined for a session no person held in a terminal, or with nothing in it. */
async function summaryOf(
  path: string,
  size: number,
): Promise<{ title: string; folder: string } | undefined> {
  const found = await ends(path, size);
  if (found === undefined) return undefined;
  const head = found.head.flatMap((line) => parse(line) ?? []);
  // The first one says who started it.
  if (
    head.find((line) => line.entrypoint !== undefined)?.entrypoint !== "cli"
  ) {
    return undefined;
  }
  const folder = head.find((line) => line.cwd !== undefined)?.cwd;
  const said = head.find(isTyped);
  // Only commands such as /model: there is no conversation to import.
  const isHeld =
    said !== undefined || head.some((line) => line.type === "assistant");
  if (folder === undefined || !isHeld) return undefined;
  const given = found.tail
    .filter((line) => line.includes('"ai-title"'))
    .flatMap((line) => parse(line) ?? [])
    .findLast((line) => line.type === "ai-title")?.aiTitle;
  const title = oneLine(
    given ?? (said === undefined ? "" : asTyped(textOf(blocksOf(said)))),
  );
  return { title: title === "" ? UNTITLED : title, folder };
}

/** Only "it is not there" may mean gone: anything else must not lose a chat (F9). */
function unlessMissing(error: unknown): null {
  if (error instanceof Error && "code" in error && error.code === "ENOENT") {
    return null;
  }
  throw error;
}

export function createTerminalSessions(
  configFolder: string,
  { maxBytes = MAX_BYTES }: { readonly maxBytes?: number } = {},
): TerminalSessions {
  const projects = join(configFolder, "projects");

  /** A regular file with one name, in a real folder: no link and no network (S46). */
  async function statOf(folder: string, sessionId: string) {
    const directory = join(projects, folder);
    const path = join(directory, `${sessionId}.jsonl`);
    const [parent, file] = await Promise.all([
      lstat(directory).catch(unlessMissing),
      lstat(path).catch(unlessMissing),
    ]);
    return parent?.isDirectory() === true &&
      file?.isFile() === true &&
      file.nlink === 1
      ? { path, size: file.size, mtimeMs: file.mtimeMs }
      : undefined;
  }

  const isNetwork = () => /^[\\/]{2}/.test(configFolder);

  async function folders(): Promise<readonly string[]> {
    const found = await lstat(projects).catch(unlessMissing);
    if (found?.isDirectory() !== true) return [];
    const entries = await readdir(projects, { withFileTypes: true });
    return entries.flatMap((each) => (each.isDirectory() ? [each.name] : []));
  }

  async function find(sessionId: string) {
    if (isNetwork() || !SessionId.safeParse(sessionId).success) {
      return undefined;
    }
    for (const folder of await folders()) {
      const found = await statOf(folder, sessionId);
      if (found !== undefined) return found;
    }
    return undefined;
  }

  async function listIn(folder: string): Promise<TerminalSession[]> {
    const names = await readdir(join(projects, folder)).catch(() => []);
    const found: TerminalSession[] = [];
    for (const name of names) {
      const sessionId = name.replace(/\.jsonl$/, "");
      if (sessionId === name || !SessionId.safeParse(sessionId).success) {
        continue;
      }
      const file = await statOf(folder, sessionId).catch(() => undefined);
      if (file === undefined) continue;
      // One unreadable file must not hide the rest.
      const summary = await summaryOf(file.path, file.size).catch(
        () => undefined,
      );
      if (summary === undefined) continue;
      found.push({
        sessionId,
        ...summary,
        updatedAt: new Date(file.mtimeMs).toISOString(),
        isTooLarge: file.size > maxBytes,
      });
    }
    return found;
  }

  const failed = () =>
    err("IO_ERROR", "The terminal sessions could not be read");

  return {
    async list() {
      if (isNetwork()) return failed();
      try {
        const found: TerminalSession[] = [];
        for (const folder of await folders()) {
          found.push(...(await listIn(folder)));
        }
        return ok(
          found.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
        );
      } catch {
        return failed();
      }
    },

    async read(sessionId) {
      try {
        const file = await find(sessionId);
        if (file === undefined) return err("NOT_FOUND", "No such session");
        if (file.size > maxBytes) {
          return err("ATTACHMENT_TOO_LARGE", "The session file is too large");
        }
        const summary = await summaryOf(file.path, file.size);
        if (summary === undefined) {
          return err("NOT_FOUND", "Not a terminal session");
        }
        const { size, mtimeMs } = file;
        return ok({
          ...(await readLines(file.path)),
          ...summary,
          size,
          mtimeMs,
        });
      } catch {
        return failed();
      }
    },

    async stamp(sessionId) {
      const file = await find(sessionId);
      return file === undefined
        ? null
        : { size: file.size, mtimeMs: file.mtimeMs };
    },
  } satisfies TerminalSessions;
}
