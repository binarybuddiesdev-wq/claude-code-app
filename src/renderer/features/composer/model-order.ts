const FAMILIES = ["Fable", "Opus", "Sonnet", "Haiku"];

const rank = (name: string) => {
  const at = FAMILIES.findIndex((family) => name.startsWith(family));
  return at === -1 ? FAMILIES.length : at;
};

/** Older models as the desktop app lists them: by family, newest first. */
export function byFamily<Model extends { readonly name: string }>(
  models: readonly Model[],
): Model[] {
  return models.toSorted(
    (a, b) =>
      rank(a.name) - rank(b.name) ||
      b.name.localeCompare(a.name, "en", { numeric: true }),
  );
}
