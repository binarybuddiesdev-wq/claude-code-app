---
name: react-developer
description: Use before writing or changing anything in src/renderer of Claude Code App — React components, stores, hooks, styles. Covers the store pattern, the event reducer, component rules, safe rendering of chat content, accessibility and component tests.
---

# React developer

Read with `docs/07-CODE-DESIGN.md` §7 (state), §8 (tests) and `docs/05-UI.md`. Load
`ui-quality` as well for anything the user can see.

## Structure

- Code lives in `src/renderer/features/<feature>/` (its components, hooks, store slice,
  styles). Small shared presentational parts live in `src/renderer/ui/`.
- One exported component per file, in a `PascalCase.tsx` file. No default exports.
- Function components only. No component defined inside another component.
- The renderer imports `shared/`, React and UI libraries only. Never `main/`,
  `preload/`, Node or Electron.

## State

- No state library. Stores are built with `stores/create-store.ts` and read through
  selector hooks on `useSyncExternalStore`, so a component re-renders only when its
  slice changes.
- All chat view state comes from the pure reducer `applyEvent(state, ChatEvent)`. It is
  the only place that knows how events become messages, steps and cards. The same
  reducer builds the view from stored events and from live ones.
- Components never read `window.claudeCodeApp`. They call `renderer/api.ts` functions
  or store actions. Stores receive the api object by constructor so tests pass a fake.
- Menu-open, hover and input text stay in component state. Anything shared goes in a
  store.
- Components and hooks are adapters: they select state and call actions. Decisions and
  data shaping live in the reducer, the store or a pure function with its own test.

## Hooks

- Follow the Rules of Hooks; the lint rule is an error.
- An effect is for syncing with something outside React. Do not use an effect to derive
  state or to react to a state change you could handle in the event handler.
- Every listener, timer and subscription has a cleanup.
- Add `useMemo`, `useCallback` or `memo` only for a measured problem or a stable
  identity a dependency array needs. Say which in a comment.

## Rendering chat content safely

These are security controls (`docs/04-SECURITY.md` S10 to S13). Load `security-controls`
when touching them.

- Assistant text goes through react-markdown without `rehype-raw`. Tool inputs and
  results render as text.
- `dangerouslySetInnerHTML` is allowed in exactly one place: the syntax highlighter's
  escaped output.
- Remote images are shown as a link, never loaded.
- Links call the api's `shell.openExternal`; they never navigate the window.

## Streaming and lists

- Text deltas update only the streaming message. Finished messages do not re-render.
- Lists are keyed by a stable id (message id, tool use id, chat id), never by index.
- Deltas are batched per animation frame.

## Styling

- Plain CSS modules. Colours, sizes, radii, spacing and fonts come from the variables
  in `styles/tokens.css` only; no literal colour or pixel value in a component style
  where a token exists.
- Both themes must work; never hard-code a theme-specific colour.

## Errors

- One error boundary around the app and one around each chat view.
- Failures show inline where they happened, with wording from
  `features/health/error-messages.ts`. Nothing is reported only in a toast or only in
  the console.

## Accessibility

Native elements first (`button`, `a`, `input`, `dialog`). Every control has an
accessible name, a visible focus ring and keyboard operation. The approval card rules
(no default focus, no Enter to allow, 500 ms delay) are security rules, not style.

## Tests

- Component tests (Vitest, jsdom, Testing Library) for every component with behaviour:
  what the user can do and what they then see. Query by role and name.
- The reducer and every selector have unit tests.
- Fake only `renderer/api.ts`. Do not mock React, the store helper or child components.
- jsdom has no layout: a passing component test proves nothing about wrapping, overflow
  or contrast. Those are checked as `ui-quality` describes.
