# Phase 2 hand-off · minimal chat

## Task list (written before coding)

| # | Task | Serves |
|---|---|---|
| 1 | Dependencies: `react-markdown`, `remark-gfm`, `highlight.js`; jsdom and Testing Library | 02 §2; 07 §8 |
| 2 | `shared/`: `Folder`, `Health`, channel names, request schemas, the `Api` type | S14 to S16 |
| 3 | `store/`: atomic JSON file, `folders.json` | S29, S38 |
| 4 | Services: health, folders, chats (in memory until Phase 4) | F1, F2, F6, F12; S29 |
| 5 | `claude/manager.ts`: one session per chat (idle and limit rules stay in Phase 4) | 07 §4 |
| 6 | `ipc/` handlers, `platform/` dialog and external links, preload, wiring, quit | S12, S15, S22 |
| 7 | Renderer: stores and the event reducer, health screen, folder picker, trust prompt | F1, F12; S30 |
| 8 | Renderer: messages, markdown, code blocks, links, composer, stop, status line, shell | F2, F6; S10, S11, S13 |
| 9 | Component tests, end-to-end tests with the scripted transport, `TEST-MAP.md` | 07 §8 |

## Checked against the spec and security controls

- **Approvals are Phase 3, but the CLI can ask now.** CLAUDE.md rule 3 forbids answering
  without a click, so nothing is denied automatically: the status line says an approval is
  waiting and Stop (a click) cancels, which denies it.
- **F12 "not logged in"** is only known once the CLI replies, so it shows in the chat
  with its wording and a Retry button, not on the start-up screen.
- **F2 copy buttons** (message and code block) are in scope. S5 denies every permission,
  so the end-to-end test must prove copying works.
- **S19, from the Phase 1 review finding:** a chat is refused if `claude.exe` sits inside
  its folder.
- **`folders.pick` also returns the path** (`02` §5 lists id, name, trusted): S30 and the
  header need it.
- **Not built here:** activity rows, thinking rows (Phase 3), saved chats and the sidebar
  list (Phase 4), mode and model menus (Phases 3 and 6).
