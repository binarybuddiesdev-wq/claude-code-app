// More than this is not read by anyone, and each one is parsed.
const MAX_SLIDES = 300;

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
  return Promise.all(
    order.slice(0, MAX_SLIDES).map(async (slide) => {
      const target = targets.get(slide.getAttribute("r:id")) ?? "";
      const doc = await read(`ppt/${target.replace(/^\/?(?:ppt\/)?/, "")}`);
      return all(doc, "a:p")
        .map((paragraph) =>
          [...paragraph.getElementsByTagName("a:t")]
            .map((run) => run.textContent)
            .join(""),
        )
        .filter((line) => line.trim() !== "");
    }),
  );
}
