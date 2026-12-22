import { describe, expect, it } from "vitest";
import { z } from "zod";
import { err, ok, type Result } from "../../../../src/shared/errors";
import { createHandle } from "../../../../src/main/ipc/register";
import { FakeIpcMain } from "../../../fakes/fake-ipc-main";
import { FakeLogger } from "../../../fakes/fake-logger";

type TestEvent = { readonly trusted: boolean };

const TRUSTED: TestEvent = { trusted: true };
const UNTRUSTED: TestEvent = { trusted: false };
const RenameSchema = z.object({ chatId: z.uuid(), title: z.string().min(1) });
const VALID = {
  chatId: "3f2b8c4e-9d1a-4e7b-8c2d-1a2b3c4d5e6f",
  title: "Hello",
};

function setup() {
  const ipc = new FakeIpcMain<TestEvent>();
  const logger = new FakeLogger();
  const handle = createHandle({
    ipc,
    logger,
    isTrustedSender: (event: TestEvent) => event.trusted,
  });
  return { ipc, logger, handle };
}

describe("createHandle", () => {
  it("registers the handler under the given channel", () => {
    const { ipc, handle } = setup();

    handle("chats:rename", RenameSchema, () => Promise.resolve(ok(undefined)));

    expect(ipc.channels()).toEqual(["chats:rename"]);
  });

  it("passes the validated payload to the handler and returns its result", async () => {
    const { ipc, handle } = setup();
    const received: unknown[] = [];
    handle("chats:rename", RenameSchema, (payload) => {
      received.push(payload);
      return Promise.resolve(ok(payload.title.length));
    });

    const result = await ipc.invoke("chats:rename", TRUSTED, VALID);

    expect(result).toEqual(ok(5));
    expect(received).toEqual([VALID]);
  });

  it("strips keys the schema does not define before calling the handler", async () => {
    const { ipc, handle } = setup();
    const received: unknown[] = [];
    handle("chats:rename", RenameSchema, (payload) => {
      received.push(payload);
      return Promise.resolve(ok(undefined));
    });

    await ipc.invoke("chats:rename", TRUSTED, { ...VALID, extra: "x" });

    expect(received).toEqual([VALID]);
  });

  it("returns the handler's failure result unchanged", async () => {
    const { ipc, handle } = setup();
    const failure: Result<never> = err("NOT_FOUND", "Chat not found");
    handle("chats:rename", RenameSchema, () => Promise.resolve(failure));

    expect(await ipc.invoke("chats:rename", TRUSTED, VALID)).toEqual(failure);
  });

  it("rejects a malformed payload with INVALID_REQUEST without calling the handler", async () => {
    const { ipc, logger, handle } = setup();
    let calls = 0;
    handle("chats:rename", RenameSchema, () => {
      calls += 1;
      return Promise.resolve(ok(undefined));
    });

    const result = await ipc.invoke("chats:rename", TRUSTED, { chatId: "x" });

    expect(result).toEqual(err("INVALID_REQUEST", "Invalid request payload"));
    expect(calls).toBe(0);
    expect(logger.entries).toEqual([
      {
        level: "warn",
        event: "ipc.invalid_payload",
        fields: { channel: "chats:rename" },
      },
    ]);
  });

  it("rejects an untrusted sender with UNTRUSTED_SENDER without calling the handler", async () => {
    const { ipc, logger, handle } = setup();
    let calls = 0;
    handle("chats:rename", RenameSchema, () => {
      calls += 1;
      return Promise.resolve(ok(undefined));
    });

    const result = await ipc.invoke("chats:rename", UNTRUSTED, VALID);

    expect(result).toEqual(
      err("UNTRUSTED_SENDER", "Request from an untrusted sender"),
    );
    expect(calls).toBe(0);
    expect(logger.entries).toEqual([
      {
        level: "warn",
        event: "ipc.untrusted_sender",
        fields: { channel: "chats:rename" },
      },
    ]);
  });

  it("checks the sender before the payload", async () => {
    const { ipc, handle } = setup();
    handle("chats:rename", RenameSchema, () => Promise.resolve(ok(undefined)));

    const result = await ipc.invoke("chats:rename", UNTRUSTED, "not an object");

    expect(result).toEqual(
      err("UNTRUSTED_SENDER", "Request from an untrusted sender"),
    );
  });

  it("turns an exception thrown by the handler into INTERNAL and logs its name only", async () => {
    const { ipc, logger, handle } = setup();
    handle("chats:rename", RenameSchema, () => {
      throw new TypeError("secret chat text");
    });

    const result = await ipc.invoke("chats:rename", TRUSTED, VALID);

    expect(result).toEqual(err("INTERNAL", "Unexpected error"));
    expect(logger.entries).toEqual([
      {
        level: "error",
        event: "ipc.handler_failed",
        fields: { channel: "chats:rename", errorName: "TypeError" },
      },
    ]);
  });

  it("turns a rejected handler promise into INTERNAL", async () => {
    const { ipc, handle } = setup();
    handle("chats:rename", RenameSchema, () =>
      Promise.reject(new RangeError("boom")),
    );

    expect(await ipc.invoke("chats:rename", TRUSTED, VALID)).toEqual(
      err("INTERNAL", "Unexpected error"),
    );
  });

  it("logs a thrown non-Error value by its type", async () => {
    const { ipc, logger, handle } = setup();
    const thrown: unknown = "plain string";
    handle("chats:rename", RenameSchema, () => {
      throw thrown;
    });

    await ipc.invoke("chats:rename", TRUSTED, VALID);

    expect(logger.entries[0]?.fields).toEqual({
      channel: "chats:rename",
      errorName: "string",
    });
  });
});
