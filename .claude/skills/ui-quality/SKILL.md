---
name: ui-quality
description: Use in Claude Code App before writing and before handing over any change the user can see — components, styles, layout, themes, dialogs, menus. Lists the checks every visible change must pass and how to verify them in the running app, since component tests cannot see layout.
---

# UI quality

The target is `docs/05-UI.md` and, once supplied, the reference screenshots in
`docs/reference/screenshots/`. Where they differ, the screenshots win and the document
gets corrected.

## Checks

1. **Matches the spec.** The component, its states and its wording are the ones
   `docs/05-UI.md` §5 and §6 describe. Nothing extra.
2. **Tokens only.** Colours, spacing, radii, fonts and motion come from
   `styles/tokens.css`. Spacing uses the 4, 8, 12, 16, 24, 32 scale.
3. **Both themes.** Looks right in light and dark, and follows the system setting.
4. **Every state exists and is visible:** default, hover, focus, active, disabled,
   busy, empty, error. Focus has a visible ring.
5. **Nothing jumps.** Content arriving (stream text, a card, a menu) does not shift
   what the user is reading or about to click. Reserve space; keep scroll position
   unless the user is at the bottom.
6. **Layout holds.** At the minimum window (720 × 520), at 900 px where the sidebar
   collapses, and maximised. At 100 % and 200 % zoom. Long words, long paths and long
   chat titles truncate or wrap as designed; nothing overflows its box.
7. **Contrast.** Text and meaningful icons meet WCAG AA in both themes. Colour is never
   the only signal (a denied step has a word, not just red).
8. **Keyboard.** Everything reachable with Tab in a sensible order, operable with Enter
   or Space, dismissible with Escape. The shortcuts in `docs/05-UI.md` §7 work.
9. **Semantics.** Native elements first. Every control has an accessible name. Menus,
   dialogs and live regions use the right roles. Streaming text is announced politely
   and throttled.
10. **Approval card safety.** No default focus on a button, Enter and Space do not
    allow, buttons disabled for 500 ms, full command and path shown, control and
    direction-override characters shown as visible escapes (S25, S26). These are
    security rules.
11. **Errors and destructive actions.** Errors appear inline where they happened, in
    plain words, with a way forward. Delete asks first.
12. **Content.** Plain words, sentence case, consistent names for the same thing.
13. **Motion.** 150 to 200 ms, and none when the system asks for reduced motion.
14. **No branding borrowed.** No Claude or Anthropic logo, no Anthropic fonts.

## Verify

A passing component test proves roles, names, states and handlers. It proves nothing
about wrapping, overflow, width, contrast, hover or focus rings, because jsdom computes
no layout. Check those in the running app:

1. Start it with `pnpm dev`. Stop only processes you started.
2. Look at the change at the three window sizes and at 200 % zoom.
3. Switch between light and dark.
4. Use it with the keyboard only.
5. Trigger each state: hover, disabled, busy, empty, error.
6. Where an end-to-end spec exists for the feature, add assertions for what you just
   checked by eye, so it stays checked.

## Report

End every visible change with a **UI check** block:

- **Seen in the app:** each size, theme and state you looked at and what you saw.
- **Not seen:** each check above you could only reason about from code, as a list the
  owner can run. Never write "verified" for something you did not see.
- **Deviations:** each check not met, and why.
