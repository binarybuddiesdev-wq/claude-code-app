# Phase 3 · Activity steps, approvals and modes

Started on 2026-12-23 at the owner's request, **before the reviewer accepted Phase 2**.
Commits are local; the owner pushes.

## Task list (checked against F3, F4, F5, protocol §7, S23 to S28)

Already built during Phase 2: Allow once and Deny (S23 to S26), tool rows, Manual,
Accept edits and Auto.

1. Always allow in this chat (S27) and the Deny reason (F4).
2. Diff view for Edit and Write, the current file read by main (F4, S25).
3. Activity rows: icon, summary, running and failed states, Thinking row (F3).
4. Plan mode (F5) and the "Waiting for your approval" pill (05 §5).
5. Plan checks A3 and A4 in the real app, gate, this note.

## Hand-off (2026-12-23)

All five tasks are built. Commit range: `7aee8bc..27f86ea`. Nothing pushed.

Checks (`pnpm gate` exit 0: 508 tests in 27 files; end to end: 23 passed)

- A3, A4: pass with the real CLI.
- Closing the app with a card open: no file was written.
- Enter the moment a card appears: does not allow (component test and real app).
- Accept edits: a Write ran with no card; `git init` still asked.
- Bidi override shown as an escape: component test only.
- Plan mode: nothing written before approval; Auto, Plan, approve, then the next
  write asks.

Changed from the documents, all updated in the same commits

- New channel `approvals.currentFile`: main picks the path from the pending request.
- Approving a plan moves the chat to Manual, sent with the approval.
- Runtime dependency `diff` 9.0.0: **needs your written approval (S45)**.

Not done or not seen

- "Always allow" for MCP tools: no real request observed, so it is not offered.
- Files over 200,000 bytes, binary files and files outside the chat's folder show the
  new content without a diff.
- Light theme, 200 % zoom and the minimum window size: not looked at.
