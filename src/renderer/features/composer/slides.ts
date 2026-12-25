// More than this is not read by anyone, and each one is parsed.
const MAX_SLIDES = 300;
// And the words of all of them together, as for a text file.
const MAX_CHARACTERS = 200_000;

/** The text of each slide in showing order, one string a paragraph. No pictures. */
export async function slidesOf(bytes: Uint8Array): Promise<string[][]> {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(bytes);
  const read = async (path: string) => {
    const found = zip.file(path);
    if (found === null) throw new Error("part missing");
    return new DOMParser().parseFromString(
      await found.async("string"),
      "application/xml",
    );
  };
  const all = (doc: Document, tag: string) => [
    ...doc.getElementsByTagName(tag),
  ];
  const targets = new Map(
    all(await read("ppt/_rels/presentation.xml.rels"), "Relationship").map(
      (each) => [each.getAttribute("Id"), each.getAttribute("Target") ?? ""],
    ),
  );
  const order = all(await read("ppt/presentation.xml"), "p:sldId");
  // A slide listed again is the same file: read once, or a short list could ask for
  // endless work.
  const paths = new Set(
    order.map((slide) => {
      const target = targets.get(slide.getAttribute("r:id")) ?? "";
      return `ppt/${target.replace(/^\/?(?:ppt\/)?/, "")}`;
    }),
  );
  const slides: string[][] = [];
  let left = MAX_CHARACTERS;
  for (const path of [...paths].slice(0, MAX_SLIDES)) {
    if (left <= 0) break;
    const lines: string[] = [];
    for (const paragraph of all(await read(path), "a:p")) {
      const line = [...paragraph.getElementsByTagName("a:t")]
        .map((run) => run.textContent)
        .join("")
        .slice(0, Math.max(left, 0));
      if (line.trim() === "") continue;
      lines.push(line);
      left -= line.length;
    }
    slides.push(lines);
  }
  return slides;
}
