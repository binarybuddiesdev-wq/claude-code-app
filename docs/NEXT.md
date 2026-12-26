# Next set of items

The order is the recommended one. An item that is not yet in
`01-SPEC.md` goes there first; the documents change before the code. Take an item off this
list in the commit that finishes it. Where the work stands is in `docs/HANDOFF.md`.

## 1. Chat, first

1. **Attached files, what is left.** PDF pages have
   no text selection or search. Slide charts show no category labels. The "+" menu's
   connectors have no switches.
2. **Waiting before and after each message.** Processes are now started ahead (02 §3), so
   the start-up scripts (about 9 s) are waited for only right after opening the app or
   changing folder, or when new chats follow each other faster than that. The closing
   scripts still take 3 to 6 s after each reply. Find which plugins take the time and show
   it, so the user can decide to turn one off. The app must not skip them.
3. **Steering.** A message written ahead waits for the reply to end. Find out whether Claude
   Code takes one in the middle of its work, with a contract test first.
4. **Sub-agents.** Only one row is shown for all their work. Show what they are doing.
5. **What changed.** After a reply that edited files: a list of the files with the lines added
   and removed, opening as diffs. The desktop app's card also has "Undo", which is not in the
   spec.
6. **Task list.** Show Claude's to-do list while it works. Blocked: Claude Code 2.1.358 run
   as the app runs it offered no task or to-do tool on 2026-12-26 (Sonnet, and Haiku with
   `CLAUDE_CODE_ENABLE_TASKS=1`), so there is nothing to observe. Find how the desktop app
   gets one first.
7. **`@file` suggestions** in the box, from the chat's folder.
8. **Usage and context meter.**
9. **"Open in editor"** for a file in a step (path checked in main, S13).
10. **Edit an earlier message**, not only the last. Continuing a session as a copy is proven
    (03 "Terminal sessions"); needs a design.
11. **Export a chat** to markdown.
12. **More than three chats running at once.**
13. **Desktop controls left out, for the owner to decide.** Ctrl+Enter shortcuts on a card,
    "Always allow" as the main button and "Allow and switch to Auto": each makes allowing
    easier than S26 and S27 permit. Speak and thumbs under a reply need claude.ai. A written
    file reads "Wrote"; the desktop says "Created" for a new one, which needs a protocol field.

## 2. Agreed features not built yet

1. **Edit sidebar (F33).** Specified. Tick boxes for the pages, Done, hidden ones under "More".
2. **Import terminal sessions (F34, S46).** Specified, and the copy test passed. Order of work
   in `06-PLAN.md`, Phase 8b, tasks 5 and 6.

## 3. Known faults and rough edges

- The usage limit being reached has not been seen with the real Claude Code; it cannot be
  caused on purpose.
- With Accept edits, `node --version` ran without a card. Find out which read-only commands
  Claude Code allows by itself.
- The file and folder dialogs belong to no window, so they can open behind the app.
- Every window is titled "Claude Code App", also a chat's own window.
- At 200% zoom with the sidebar opened again, the main page scrolls sideways.
- Attachments not sent yet are dropped when another chat is opened; the text is kept.
- `channels.test.ts` failed once and `drafts.test.tsx` timed out once on a busy PC. Both pass
  since. If either fails again, find the cause.
- The pool has been timed with the real Claude Code only for chats with no folder.
- The attachments test warns about two items with the same key, because the fake gives every
  file the same id.
- Not looked at: the new card and step rows at 200% zoom; Sections with a maximised window
  or 50 sections.

## 4. Before a release

- `pnpm gate` and the contract tests, once, at the end of the phase.
- `docs/handoff/` note for Phase 8b, and the reviewer's acceptance of the phases since 2.
- Rows for S46 in `SECURITY-CHECK.md` (with F34).
- Build the installer again: the one in `dist/` is older than all of this.
- Push, when the owner says so.

## 5. For the owner

- Check whether Anthropic's terms allow publishing an app like this (see the README).
- Turn on private vulnerability reporting in the GitHub repository's settings.
