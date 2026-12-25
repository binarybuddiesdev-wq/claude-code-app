const MAX = 80;
// Windows treats these names as devices, whatever the extension.
const RESERVED = /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i;

/** S33: letters, digits, dot, dash and underscore; never a path or a device. */
export function safeName(name: string): string {
  const base = name.split(/[\\/]/).at(-1) ?? "";
  const clean = base.replaceAll(/[^A-Za-z0-9._-]/g, "_").replace(/\.+$/, "");
  if (clean === "") return "file";
  const named = RESERVED.test(clean) ? `_${clean}` : clean;
  if (named.length <= MAX) return named;
  // Cut before the extension, so the file keeps its type.
  const dot = named.lastIndexOf(".");
  const extension = dot > 0 ? named.slice(dot).slice(0, 10) : "";
  return named.slice(0, MAX - extension.length) + extension;
}

// Not allowed in a Windows name, unseen, or able to reverse how a name reads.
const UNSAFE = /[<>:"|?*\p{Cc}\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu;

/** The name to offer in a save dialog: the file's own, without what could mislead. */
export function suggestedName(name: string): string {
  const base = name.split(/[\\/]/).at(-1) ?? "";
  const clean = base.replaceAll(UNSAFE, "_").replace(/[. ]+$/, "");
  if (clean === "") return "file";
  return RESERVED.test(clean) ? `_${clean}` : clean;
}
