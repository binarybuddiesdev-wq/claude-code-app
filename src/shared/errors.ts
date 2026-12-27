import { z } from "zod";

export const APP_ERROR_CODES = [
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
] as const;

export const AppErrorCodeSchema = z.enum(APP_ERROR_CODES);
export type AppErrorCode = z.infer<typeof AppErrorCodeSchema>;

export const AppErrorSchema = z
  .object({
    code: AppErrorCodeSchema,
    /** For logs and developers; the renderer shows its own wording per code. */
    message: z.string(),
    detail: z.string().optional(),
  })
  .readonly();
export type AppError = z.infer<typeof AppErrorSchema>;

export type Success<T> = { readonly ok: true; readonly value: T };
export type Failure = { readonly ok: false; readonly error: AppError };
/** Expected failures are values, never exceptions (07-CODE-DESIGN §6). */
export type Result<T> = Success<T> | Failure;

export function ok<T>(value: T): Success<T> {
  return { ok: true, value };
}

export function err(
  code: AppErrorCode,
  message: string,
  detail?: string,
): Failure {
  const error: AppError =
    detail === undefined ? { code, message } : { code, message, detail };
  return { ok: false, error };
}
