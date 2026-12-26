import { describe, expect, it } from "vitest";
import { parseLine } from "../../../../src/main/claude/protocol";
import { Session } from "../../../../src/main/claude/session";
import type { SessionStart } from "../../../../src/main/ports";
import type { ChatEvent } from "../../../../src/shared/chat";
import { FakeLogger } from "../../../fakes/fake-logger";
import { fakeTransports } from "../../../fakes/fake-transport";

const parse = (value: unknown) => parseLine(JSON.stringify(value));
const window = (utilization: number) => ({ utilization, resetsAt: 100 });
const LIMITS = {
  type: "rate_limit_event",
  rate_limit_info: {
    unifiedWindows: { five_hour: window(0.11), seven_day: window(0.22) },
  },
};
const ANSWER = {
  type: "assistant",
  message: {
    id: "m1",
    model: "claude-haiku-5-5",
    content: [{ type: "text", text: "ok" }],
    usage: {
      input_tokens: 1000,
      cache_creation_input_tokens: 2000,
      cache_read_input_tokens: 6000,
      output_tokens: 1000,
    },
  },
};
const RESULT = {
  type: "result",
  is_error: false,
  result: "ok",
  modelUsage: {
    "claude-other": { contextWindow: 1 },
    "claude-haiku-5-5": { contextWindow: 200_000 },
  },
};

describe("usage meter (F39)", () => {
  it("reads the plan limits in percent", () => {
    expect(parse(LIMITS)).toEqual({
      kind: "limits",
      fiveHour: { percent: 11, resetsAt: 100 },
      week: { percent: 22, resetsAt: 100 },
    });
  });

  it("ignores a reset time no date can hold", () => {
    const unifiedWindows = { five_hour: { utilization: 0, resetsAt: 1e20 } };

    expect(
      parse({
        type: "rate_limit_event",
        rate_limit_info: { unifiedWindows },
      }),
    ).toMatchObject({ kind: "ignored" });
  });

  it("ignores a limit event without figures", () => {
    expect(parse({ type: "rate_limit_event" })).toMatchObject({
      kind: "ignored",
    });
  });

  it("reports how full the context is when the turn ends", () => {
    const { factory, started } = fakeTransports();
    const start: SessionStart = {
      cwd: "C:\\work",
      sessionId: "0f8fad5b-d9cb-469f-a165-70867728950e",
      isResume: false,
      mode: "manual",
      model: "default",
      effort: "default",
      addDir: undefined,
    };
    const session = new Session(factory, start, new FakeLogger());
    const events: ChatEvent[] = [];
    session.onEvent((event) => events.push(event));
    session.send({ text: "hi", images: [] });
    const cli = started[0];
    cli?.say({ type: "system", subtype: "init" });
    cli?.say(LIMITS);
    cli?.say(ANSWER);
    cli?.say(RESULT);

    expect(events.filter((event) => event.kind === "meter")).toEqual([
      {
        kind: "meter",
        fiveHour: { percent: 11, resetsAt: 100 },
        week: { percent: 22, resetsAt: 100 },
      },
      { kind: "meter", context: 5 },
    ]);
  });
});
