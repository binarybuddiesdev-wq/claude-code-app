# Phase 4 · History

Started on 2026-12-23 at the owner's request, **before the reviewer accepted Phase 2
or 3**. Commits are local; the owner pushes.

## Task list (checked against F8, F9, architecture §3 and §6, S38 to S40)

1. `store/chat-store.ts`: `index.json` and per-chat `events.ndjson`; a cut last line is
   dropped; delete removes the folder and the entry (S40); title and text search.
2. Process manager: idle stop after 10 minutes, at most 3 processes.
3. Service and channels: save stored events, list, open, rename, delete, search,
   resume, read-only when the session or folder is gone.
4. Sidebar: date groups, rename, delete with confirmation, search, running and waiting
   marks.
5. Plan checks A7, A8 and the rest of the Phase 4 list, gate, hand-off note.

## Hand-off (2026-12-23)

All five tasks are built. Commit range: `a44845c..a024a3d`. Nothing pushed.

Checks (`pnpm gate` exit 0: 556 tests in 30 files; end to end: 24 passed)

- A7: pass with the real CLI, after killing the app mid-reply. The chat reopened,
  showed what was saved and resumed.
- A truncated last line in `events.ndjson`: unit test.
- Delete removes the chat's folder: pass in the real app.
- Transcript moved away: the chat opens read-only with the notice.
- **A8: not checked.** The owner looks in the Claude desktop app's chat list after
  creating a chat here.

Changed from the documents, updated in the same commits

- Opening a saved chat starts its process, which is how a lost session is seen.
- A reopened chat uses the stricter of its saved mode and the current one.
- New chat no longer stops the reply in the chat you leave.

Not done or not seen

- With three chats busy at once, a fourth still starts (the limit only stops idle ones).
- Search reads every chat from disk.
- The reply that was streaming when the app was killed is not saved.
