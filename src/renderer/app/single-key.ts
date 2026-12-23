/** Typing anywhere writes a message; "/" goes to a list's search box. */
export function handleSingleKey(event: KeyboardEvent): void {
  if (event.ctrlKey || event.altKey || event.metaKey) return;
  // One visible character; Space is left to buttons and scrolling.
  if (event.key.length !== 1 || event.key === " ") return;
  const from = event.target;
  if (
    from instanceof Element &&
    from.closest("input, textarea, select, [contenteditable], [role=menu]")
  ) {
    return;
  }
  if (document.querySelector("[aria-modal]") !== null) return;
  const search =
    event.key === "/"
      ? document.querySelector<HTMLElement>('input[type="search"]')
      : null;
  // The character itself must not land in the search box.
  if (search !== null) event.preventDefault();
  (search ?? document.querySelector<HTMLElement>("textarea"))?.focus();
}
