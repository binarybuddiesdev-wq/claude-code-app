/**
 * Contract tests: the real claude.exe, through the app's own modules. They use the
 * owner's plan quota, so prompts are tiny and the model is haiku. `--safe-mode` is
 * added here only, to keep the user's hooks and plugins out of the run, except where
 * connectors are what is tested.
 */
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { crc32, deflateSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildArgs } from "../../src/main/claude/args";
import { buildEnv } from "../../src/main/claude/env";
import { createClaudeLocator } from "../../src/main/claude/locate";
import { Session } from "../../src/main/claude/session";
import { ChildProcessTransport } from "../../src/main/claude/transport";
import type { SessionStart } from "../../src/main/ports";
import type { ChatEvent, PermissionMode } from "../../src/shared/chat";
import { FakeLogger } from "../fakes/fake-logger";

// A test run started from inside Claude Code must not pass its own variables on.
const env = Object.fromEntries(
  Object.entries(process.env).filter(
    ([name]) => !/^(CLAUDE|ANTHROPIC)/i.test(name),
  ),
);

let executable = "";
// Created at load time: the first chat is built before `beforeAll` runs. The long form
// matters: the CLI asks for approval on any write below an 8.3 short path.
const cwd = realpathSync.native(mkdtempSync(join(tmpdir(), "contract-")));
const open: Session[] = [];
const pids: number[] = [];

beforeAll(async () => {
  const found = await createClaudeLocator({
    env,
    cwd: process.cwd(),
  }).locate();
  if (!found.ok) throw new Error(found.error.message);
  executable = found.value.path;
});

afterAll(async () => {
  await Promise.all(open.map((session) => session.dispose()));
  rmSync(cwd, { recursive: true, force: true, maxRetries: 5 });
});

class TrackedTransport extends ChildProcessTransport {
  constructor(
    start: SessionStart,
    readonly lines: string[],
    extra: readonly string[],
  ) {
    super(
      executable,
      [...buildArgs(start), ...extra],
      start.cwd,
      // With file checkpoints, as the app starts a saved chat (F49).
      buildEnv(env, false, true),
    );
    if (this.pid !== undefined) pids.push(this.pid);
    this.onLine((line) => lines.push(line));
  }
}

function chat(
  options: Partial<SessionStart> = {},
  extra: readonly string[] = [],
  /** Without the user's hooks and plugins; a run about connectors needs them. */
  isSafe = true,
) {
  const start: SessionStart = {
    cwd,
    sessionId: randomUUID(),
    isResume: false,
    mode: "manual",
    model: "haiku",
    effort: "default",
    addDir: undefined,
    ...options,
  };
  const lines: string[] = [];
  const session = new Session(
    (next) =>
      new TrackedTransport(
        next,
        lines,
        isSafe ? ["--safe-mode", ...extra] : extra,
      ),
    start,
    new FakeLogger(),
  );
  open.push(session);
  const events: ChatEvent[] = [];
  let onEvent: (event: ChatEvent) => void = () => undefined;
  session.onEvent((event) => {
    events.push(event);
    onEvent(event);
  });

  /** Sends and resolves with this turn's events; `react` sees each as it arrives. */
  const turn = (
    text: string,
    react: (event: ChatEvent) => void = () => undefined,
    images: Parameters<Session["send"]>[0]["images"] = [],
  ) =>
    new Promise<ChatEvent[]>((resolve) => {
      const from = events.length;
      onEvent = (event) => {
        react(event);
        if (event.kind === "turn_end") resolve(events.slice(from));
      };
      expect(session.send({ text, images }).ok).toBe(true);
    });

  return { session, turn, lines, sessionId: start.sessionId };
}

/** What Claude Code has saved of one of these sessions. */
function transcript(sessionId: string): string {
  const root = join(homedir(), ".claude", "projects");
  const file = readdirSync(root)
    .map((folder) => join(root, folder, `${sessionId}.jsonl`))
    .find((path) => existsSync(path));
  if (file === undefined) throw new Error("No transcript");
  return readFileSync(file, "utf8");
}

const reply = (events: ChatEvent[]) =>
  events
    .flatMap((event) => (event.kind === "assistant_text" ? [event.text] : []))
    .join(" ")
    .toLowerCase();
const outcome = (events: ChatEvent[]) =>
  events.flatMap((event) =>
    event.kind === "turn_end" ? [event.outcome] : [],
  )[0];
const answer =
  (session: Session, behavior: "allow" | "deny") => (event: ChatEvent) => {
    if (event.kind === "approval_request") {
      session.answerApproval(event.requestId, { behavior });
    }
  };
const write = (file: string) =>
  `Use the Write tool to create ${file} containing hi. Then reply done.`;

function redPng(size = 32): string {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2], 8);
  const row = Buffer.from([
    0,
    ...Array.from({ length: size }, () => [255, 0, 0]).flat(),
  ]);
  const pixels = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]).toString("base64");
}

describe("claude.exe contract", () => {
  const main = chat();

  it("rewinds a written file to before the message (F49)", async () => {
    const { session } = chat({ mode: "acceptEdits" });
    const file = join(cwd, "rewound.txt");
    writeFileSync(file, "before\n");
    const checkpoint = randomUUID();
    await new Promise<void>((resolve) => {
      session.onEvent((event) => {
        if (event.kind === "turn_end") resolve();
      });
      session.send({
        text: "Use the Write tool to overwrite rewound.txt with the word after, then to create an empty file empty.txt. No other tools.",
        images: [],
        checkpoint,
      });
    });
    expect(readFileSync(file, "utf8")).toContain("after");

    const changing = await session.rewind(checkpoint, true);
    // Whether an empty new file is listed is what 03 records; the app checks it anyway.
    expect(changing.ok && changing.value).toContain(file);
    process.stdout.write(
      `empty file listed: ${String(changing.ok && changing.value.length > 1)}\n`,
    );
    expect(readFileSync(file, "utf8")).toContain("after");

    expect((await session.rewind(checkpoint, false)).ok).toBe(true);
    expect(readFileSync(file, "utf8")).toBe("before\n");
  }, 180_000);

  it("says what an edited file held before (F38 line numbers)", async () => {
    const { turn } = chat({ mode: "acceptEdits" });
    writeFileSync(join(cwd, "edited.txt"), "one\ntwo\nthree\n");

    const events = await turn(
      "Use the Read tool on edited.txt, then the Edit tool to replace the word three with four. Reply done.",
    );

    expect(events).toContainEqual(
      expect.objectContaining({ kind: "tool_result", firstLine: 3 }),
    );
  }, 180_000);

  it("streams a text reply", async () => {
    const events = await main.turn("Reply with the single word ok.");

    expect(outcome(events)).toBe("done");
    expect(events.map((event) => event.kind)).toContain("assistant_text_delta");
    expect(reply(events)).toContain("ok");
  });

  it("reports the plan limits and how full the context is (F39)", async () => {
    const events = await chat().turn("Reply with exactly: ok");
    const meters = events.filter((event) => event.kind === "meter");

    expect(meters.some((meter) => meter.fiveHour !== undefined)).toBe(true);
    expect(meters.some((meter) => meter.context !== undefined)).toBe(true);
  }, 120_000);

  it("reads an image in a second turn of the same process", async () => {
    const events = await main.turn(
      "What colour is this image? Answer with one word.",
      undefined,
      [{ mediaType: "image/png", data: redPng() }],
    );

    expect(reply(events)).toContain("red");
  });

  it("asks before writing, and Deny leaves no file", async () => {
    const events = await main.turn(
      write("denied.txt"),
      answer(main.session, "deny"),
    );

    expect(events).toContainEqual(
      expect.objectContaining({ kind: "approval_request", toolName: "Write" }),
    );
    expect(events).toContainEqual(
      expect.objectContaining({ kind: "tool_result", denied: true }),
    );
    expect(existsSync(join(cwd, "denied.txt"))).toBe(false);
  });

  it("writes the file on Allow", async () => {
    await main.turn(write("allowed.txt"), answer(main.session, "allow"));

    expect(existsSync(join(cwd, "allowed.txt"))).toBe(true);
  });

  it("stays usable after an interrupt", async () => {
    let isStopped = false;
    const events = await main.turn("Count from 1 to 300.", (event) => {
      if (event.kind === "assistant_text_delta" && !isStopped) {
        isStopped = true;
        main.session.stop();
      }
    });
    const next = await main.turn("Reply with the single word ok.");

    expect(outcome(events)).toBe("stopped");
    expect(outcome(next)).toBe("done");
  });

  it("applies a mode change and a model change to the live process", async () => {
    const mode: PermissionMode = "acceptEdits";
    main.session.setMode(mode);
    main.session.setModel("haiku");

    const events = await main.turn(write("accepted.txt"));

    expect(events.map((event) => event.kind)).not.toContain("approval_request");
    expect(existsSync(join(cwd, "accepted.txt"))).toBe(true);
    const replies = main.lines.filter((line) =>
      line.includes('"control_response"'),
    );
    expect(replies.some((line) => line.includes('"acceptEdits"'))).toBe(true);
    expect(replies.some((line) => line.includes("haiku"))).toBe(true);
  });

  it("resumes the conversation in a new process", async () => {
    await main.session.dispose();
    const resumed = chat({ sessionId: main.sessionId, isResume: true });

    const events = await resumed.turn(
      "What colour was the image earlier? One word.",
    );

    expect(reply(events)).toContain("red");
    await resumed.session.dispose();
  });

  it("continues a copy and leaves the first session as it was (F34)", async () => {
    const before = transcript(main.sessionId);
    const ask = "What colour was the image earlier? One word.";
    const copy = chat({}, ["--resume", main.sessionId, "--fork-session"]);

    expect(reply(await copy.turn(ask))).toContain("red");
    await copy.session.dispose();
    const later = chat({ sessionId: copy.sessionId, isResume: true });

    expect(reply(await later.turn(ask))).toContain("red");
    await later.session.dispose();
    expect(transcript(main.sessionId)).toBe(before);
  });

  // Needs one connector in use. The test's folder is its own, so nothing the user works
  // in is changed.
  it("switches a connector off and on for its folder (F22)", async () => {
    const { session, turn } = chat({}, [], false);
    await turn("Reply with exactly: ok");
    const inUse = (await session.connectors()).find(
      (each) => each.status === "connected",
    );
    if (inUse === undefined) throw new Error("Set up a connector to test with");
    const status = async () =>
      (await session.connectors()).find((each) => each.name === inUse.name)
        ?.status;

    expect((await session.switchConnector(inUse.name, false)).ok).toBe(true);
    expect(await status()).toBe("disabled");
    expect((await session.switchConnector(inUse.name, true)).ok).toBe(true);
    expect((await session.switchConnector("no-such-one", false)).ok).toBe(
      false,
    );
  }, 120_000);

  it("asks a question and takes the answer (F36)", async () => {
    const asking = chat();

    const events = await asking.turn(
      "Use the AskUserQuestion tool to ask whether I prefer Red or Blue. Then reply with my choice.",
      (event) => {
        if (event.kind !== "approval_request") return;
        const [first] = event.questions ?? [];
        if (first === undefined) return;
        asking.session.answerApproval(event.requestId, {
          behavior: "answer",
          answers: { [first.question]: "Blue" },
        });
      },
    );

    const results = events.flatMap((event) =>
      event.kind === "tool_result" && !event.isError ? [event.content] : [],
    );
    expect(results.join()).toContain("Blue");
    await asking.session.dispose();
  });

  it("reports a session it cannot resume", async () => {
    const lost = chat({ isResume: true });

    const events = await lost.turn("ok");

    expect(events).toContainEqual(
      expect.objectContaining({ kind: "notice", code: "SESSION_LOST" }),
    );
    expect(outcome(events)).toBe("error");
  });

  it("leaves no claude.exe of its own running (plan check)", async () => {
    await Promise.all(open.map((session) => session.dispose()));

    const alive = pids.filter((pid) => {
      try {
        process.kill(pid, 0);
        return true;
      } catch {
        // Signal 0 throws when there is no such process.
        return false;
      }
    });
    expect(pids.length).toBeGreaterThan(0);
    expect(alive).toEqual([]);
  });
});
