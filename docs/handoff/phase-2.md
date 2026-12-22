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

## Redesign (owner's request during the phase)

The owner asked for the desktop app's look now, not in Phase 6. `05-UI.md` was rewritten
from the reference screenshots first. Built: own title row with Windows' buttons, sidebar,
new-chat and chat layouts, folder menu, measured dark tokens, bundled display font.

## Results

- Full gate, component and end-to-end tests: see the hand-over message.
- Real `claude.exe`: reply streamed, Stop took 0.3 s, the next message worked. The first
  reply took 18 s from a cold start; the cause is not yet measured.
- Start-up script: 424 KB minified (budget 600 KB), down from 1.25 MB unminified.

## Departures from the documents

- On quit the CLI process tree is ended at once, not by the graceful steps of `02` §8.
- Chats live in memory until Phase 4; approvals wait until Phase 3 (Stop cancels).
- New channel `shell.copyText`: S5 denies the renderer the clipboard.
- New dev dependency `@fontsource-variable/source-serif-4` (font named in `05` §3).
- `JetBrains Mono` and `Inter` are no longer bundled; Windows fonts are used.

## For the reviewer to decide

- A security review suggested excluding every known folder from the start-up health
  check. Not done: the default install is under the user's home folder, so opening the
  home folder once would report Claude Code as missing. S19 names the chat's folder and
  the current directory, which are enforced.

## Not checked

- No light-theme reference screenshot; light colours are derived.
- By hand: 200 % zoom, dragging the window, the Windows buttons on theme change, no
  console window (A1).
- The 1.5 s start and 20 000 character typing budgets are not measured.

## Skills used

developer, react-developer, security-controls, ui-quality, manage-dependencies,
verify-implementation, git-commit.

## Pulled forward from Phase 3 (owner's request)

Replies stalled on tool requests, so the approval card was built now: Allow once and
Deny (S23 to S26). Still Phase 3: line diffs against the current file, Deny reason,
Always allow, activity rows, permission modes.

## Auto mode (owner's decision, 2026-12-22)

F5 changed: Auto is the default and the mode menu sits under the composer. Tried with
CLI 2.1.355: a file write and a command ran without an approval request. Also pulled
forward: tool rows and the working indicator.

## Effort and model versions (owner's request)

F10 extended. The CLI reports model names and effort levels (`initialize`, `get_settings`).
Effort changes mid-chat with `apply_flag_settings`, which carries only `effortLevel`.
