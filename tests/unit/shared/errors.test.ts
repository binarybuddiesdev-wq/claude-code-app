import { describe, expect, it } from "vitest";
import { APP_ERROR_CODES, err, ok } from "../../../src/shared/errors";

describe("ok", () => {
  it("wraps a value in a successful result", () => {
    expect(ok(42)).toEqual({ ok: true, value: 42 });
  });

  it("wraps undefined for operations that return nothing", () => {
    expect(ok(undefined)).toEqual({ ok: true, value: undefined });
  });
});

describe("err", () => {
  it("builds a failed result with code and message", () => {
    expect(err("NOT_FOUND", "Chat not found")).toEqual({
      ok: false,
      error: { code: "NOT_FOUND", message: "Chat not found" },
    });
  });

  it("includes detail only when it is given", () => {
    const result = err("IO_ERROR", "Write failed", "ENOSPC");

    expect(result).toEqual({
      ok: false,
      error: { code: "IO_ERROR", message: "Write failed", detail: "ENOSPC" },
    });
  });

  it("omits the detail key when no detail is given", () => {
    const result = err("INTERNAL", "Unexpected error");

    expect(Object.keys(result.error)).toEqual(["code", "message"]);
  });
});

describe("APP_ERROR_CODES", () => {
  it("lists every code from the design document", () => {
    expect(APP_ERROR_CODES).toEqual([
      "CLAUDE_NOT_FOUND",
      "CLAUDE_NOT_LOGGED_IN",
      "SESSION_LOST",
      "CHAT_CHANGED",
      "SESSION_BUSY",
      "FOLDER_NOT_TRUSTED",
      "ATTACHMENT_TOO_LARGE",
      "ATTACHMENT_BAD_TYPE",
      "ATTACHMENT_LIMIT",
      "NOT_FOUND",
      "INVALID_REQUEST",
      "UNTRUSTED_SENDER",
      "IO_ERROR",
      "CHANGE_FAILED",
      "OPEN_FAILED",
      "FILE_GONE",
      "FILES_CHANGED",
      "UNDO_FAILED",
      "UPDATE_FAILED",
      "GIT_MISSING",
      "INTERNAL",
    ]);
  });
});
