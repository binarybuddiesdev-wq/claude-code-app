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
