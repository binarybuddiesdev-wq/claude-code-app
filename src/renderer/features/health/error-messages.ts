import type { AppErrorCode } from "../../../shared/errors";

/** The user wording for every error code (07 §6). */
export const ERROR_MESSAGES: Readonly<Record<AppErrorCode, string>> = {
  CLAUDE_NOT_FOUND: "Claude Code is not installed",
  CLAUDE_NOT_LOGGED_IN:
    'Open a terminal, run "claude", log in, then click Retry.',
  SESSION_LOST: "Claude Code no longer has this conversation.",
  CHAT_CHANGED:
    "The terminal session had grown, so it was copied again. Read what is new, then send.",
  SESSION_BUSY: "A reply is still in progress.",
  FOLDER_NOT_TRUSTED:
    "This folder is not trusted. Choose it with “Add folder…” to review it.",
  ATTACHMENT_TOO_LARGE: "That file is too large.",
  ATTACHMENT_BAD_TYPE: "That file type is not supported.",
  ATTACHMENT_LIMIT: "Too many attachments.",
  NOT_FOUND: "That item no longer exists. Start a new chat.",
  INVALID_REQUEST: "That request was not accepted.",
  UNTRUSTED_SENDER: "That request was not accepted.",
  IO_ERROR: "The app could not read or write its data.",
  UPDATE_FAILED:
    "The update could not be fetched. Check your connection and try again.",
  GIT_MISSING:
    "Git is needed first. Install it from git-scm.com/downloads/win, then restart the app.",
  CHANGE_FAILED:
    "Claude Code could not do that. Try it in a terminal to see why.",
  OPEN_FAILED:
    "The app could not open this file. Use Show in Explorer to check it.",
  FILE_GONE: "The file is not there any more.",
  UNDO_FAILED:
    "Undo did not finish. Copies of the files as they were are in the Recycle Bin, in a folder named “Before undo”.",
  FILES_CHANGED:
    "A file was changed since Claude left it, so nothing was undone.",
  INTERNAL: "Something went wrong.",
};
