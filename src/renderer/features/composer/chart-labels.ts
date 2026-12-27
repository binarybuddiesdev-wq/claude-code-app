// The file is untrusted: these bound what one chart can cost (S47).
const MAX_POINTS = 10_000;
const MAX_LEVELS = 8;
const MAX_NAME = 200;
const CHART = "http://schemas.openxmlformats.org/drawingml/2006/chart";

/**
 * The slide library reads one level of category labels, so a chart with groups is drawn
 * with none. This gives it one level: each label, with its group's name under the first.
 */
export function withPlainCategories(xml: string): string {
  if (!xml.includes("multiLvlStrRef")) return xml;
  const parsed = new DOMParser().parseFromString(xml, "application/xml");
  if (parsed.getElementsByTagName("parsererror").length > 0) return xml;
  for (const many of Array.from(parsed.getElementsByTagName("*"))) {
    // One inside another is no chart's: the inner one goes with the outer.
    if (many.localName === "multiLvlStrRef" && many.isConnected) {
      flatten(parsed, many);
    }
  }
  return new XMLSerializer().serializeToString(parsed);
}

const childrenNamed = (of: Element, name: string) =>
  Array.from(of.children).filter((each) => each.localName === name);

function flatten(parsed: Document, many: Element): void {
  const labels = new Map<number, string[]>();
  // The first level is the innermost; the ones after it name its groups. Only direct
  // children are read, so nothing nested is counted twice.
  const levels = childrenNamed(many, "multiLvlStrCache")
    .flatMap((cache) => childrenNamed(cache, "lvl"))
    .slice(0, MAX_LEVELS);
  for (const [depth, level] of levels.entries()) {
    for (const point of childrenNamed(level, "pt")) {
      const index = Number(point.getAttribute("idx"));
      if (!Number.isInteger(index) || index < 0 || index >= MAX_POINTS)
        continue;
      const names = labels.get(index) ?? [];
      const [value] = childrenNamed(point, "v");
      // One name a level for each place, however often the file lists it.
      names[depth] ??= (value?.textContent ?? "").slice(0, MAX_NAME);
      labels.set(index, names);
    }
  }
  // A fixed name: the file's own could be as long as it likes, and is written each time.
  const make = (name: string) => parsed.createElementNS(CHART, `c:${name}`);
  const plain = make("strLit");
  // Declared here, or Chromium writes whatever prefix the file bound to the namespace.
  plain.setAttributeNS("http://www.w3.org/2000/xmlns/", "xmlns:c", CHART);
  const count = make("ptCount");
  const points = [...labels].sort(([a], [b]) => a - b);
  count.setAttribute("val", String((points.at(-1)?.[0] ?? -1) + 1));
  plain.append(count);
  for (const [index, names] of points) {
    const point = make("pt");
    point.setAttribute("idx", String(index));
    const value = make("v");
    value.textContent = names.filter((name) => name !== "").join("\n");
    point.append(value);
    plain.append(point);
  }
  many.replaceWith(plain);
}
