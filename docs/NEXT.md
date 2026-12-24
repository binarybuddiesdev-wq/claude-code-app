# Next set of items

Written 2026-12-24. The order is the recommended one. An item that is not yet in
`01-SPEC.md` goes there first; the documents change before the code. Take an item off this
list in the commit that finishes it.

## Done in the last session

- Sections (F32).
- The chat was tried with the real Claude Code on a small project with bugs, and made faster
  and clearer: first reply 41 s → 19 s, the next new chat 7.7 s (one run each, on a busy PC),
  plain-word steps with diffs, messages written ahead (F35), Stop while starting, and the
  reason given with Deny.

## 1. Chat, first

1. **Finish trying it out.** Not tried yet with the real Claude Code: continuing a chat after
   the app is closed and opened, images and files, plan mode from start to end, Accept edits,
   two chats working at once, a lost internet connection, the usage limit being reached, a
   very long chat, sub-agents.
2. **Waiting before and after each message.** What is left of the wait is the user's plugins:
   about 11 of 14 s at the start, and 3 to 6 s after each reply. Find which plugins take the
   time and show it, so the user can decide to turn one off. The app must not skip them.
3. **Steering.** A message written ahead waits for the reply to end. Find out whether Claude
   Code takes one in the middle of its work, with a contract test first.
4. **Sub-agents.** Only one row is shown for all their work. Show what they are doing.
5. **What changed.** After a reply that edited files: a list of the files with the lines added
   and removed, opening as diffs.
6. **Task list.** Show Claude's to-do list while it works.
7. **`@file` suggestions** in the box, from the chat's folder.
8. **Usage and context meter.**
9. **"Open in editor"** for a file in a step (path checked in main, S13).
10. **Edit an earlier message**, not only the last. Continuing a session as a copy is proven
    (03 "Terminal sessions"); needs a design.
11. **Export a chat** to markdown.
12. **More than three chats running at once.**

## 2. Agreed features not built yet

1. **Edit sidebar (F33).** Specified. Tick boxes for the pages, Done, hidden ones under "More".
2. **Import terminal sessions (F34, S46).** Specified, and the copy test passed. Order of work
   in `06-PLAN.md`, Phase 8b, tasks 5 and 6.

## 3. Known faults and rough edges

- The file and folder dialogs belong to no window, so they can open behind the app.
- Every window is titled "Claude Code App", also a chat's own window.
- At 200% zoom with the sidebar opened again, the main page scrolls sideways.
- Attachments not sent yet are dropped when another chat is opened; the text is kept.
- `channels.test.ts` failed once and `drafts.test.tsx` timed out once on a busy PC. Both pass
  since. If either fails again, find the cause.
- The attachments test warns about two items with the same key, because the fake gives every
  file the same id.
- Not looked at: the new step rows in dark theme, at 200% zoom and at 720 × 520; a folded run
  of steps with the real Claude Code; Sections with a maximised window or 50 sections.

## 4. Before a release

- `pnpm gate` and the contract tests, once, at the end of the phase.
- `docs/handoff/` note for Phase 8b, and the reviewer's acceptance of the phases since 2.
- Rows for S46 in `SECURITY-CHECK.md` (with F34).
- Build the installer again: the one in `dist/` is older than all of this.
- Push. Nothing since `origin/main` has been pushed; the owner says when.

## 5. For the owner

- Check whether Anthropic's terms allow publishing an app like this (see the README).
- Turn on private vulnerability reporting in the GitHub repository's settings.
