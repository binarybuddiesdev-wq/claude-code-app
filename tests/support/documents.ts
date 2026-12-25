import JSZip from "jszip";

/** A small PDF with one line of text on each page. No xref: readers rebuild it. */
export function pdfFile(pages: number): Uint8Array<ArrayBuffer> {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${String(pages)} /Kids [${Array.from(
      { length: pages },
      (_, at) => `${String(4 + at * 2)} 0 R`,
    ).join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ...Array.from({ length: pages }, (_, at) => {
      const text = `BT /F1 24 Tf 72 700 Td (Page number ${String(at + 1)}) Tj ET`;
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${String(5 + at * 2)} 0 R >>`,
        `<< /Length ${String(text.length)} >>\nstream\n${text}\nendstream`,
      ];
    }).flat(),
  ];
  const body = objects
    .map((object, at) => `${String(at + 1)} 0 obj\n${object}\nendobj\n`)
    .join("");
  return new TextEncoder().encode(
    `%PDF-1.7\n${body}trailer\n<< /Root 1 0 R >>\n%%EOF\n`,
  );
}

const zipped = async (parts: Readonly<Record<string, string>>) => {
  const zip = new JSZip();
  for (const [path, content] of Object.entries(parts)) zip.file(path, content);
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
};

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";

/** A Word file: one paragraph, and a link to a web page. */
export const docxFile = (text: string) =>
  zipped({
    "[Content_Types].xml": `<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
    "_rels/.rels": `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`,
    "word/_rels/document.xml.rels": `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId9" Type="${R}/hyperlink" Target="https://example.com/" TargetMode="External"/></Relationships>`,
    "word/document.xml": `<w:document xmlns:w="${W}" xmlns:r="${R}"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p><w:p><w:hyperlink r:id="rId9"><w:r><w:t>a link</w:t></w:r></w:hyperlink></w:p><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`,
  });

/** A PowerPoint file; the slides' files are numbered against the showing order. */
export const pptxFile = (slides: readonly string[]) => {
  const P = "http://schemas.openxmlformats.org/presentationml/2006/main";
  const A = "http://schemas.openxmlformats.org/drawingml/2006/main";
  const OFFICE = "application/vnd.openxmlformats-officedocument.presentationml";
  const fileOf = (at: number) => slides.length - at;
  const slide = (text: string) =>
    `<p:sld xmlns:p="${P}" xmlns:a="${A}"><p:cSld><p:spTree>` +
    `<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>` +
    `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Text"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>` +
    `<p:spPr><a:xfrm><a:off x="838200" y="838200"/><a:ext cx="7467600" cy="1143000"/></a:xfrm>` +
    `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>` +
    `<p:txBody><a:bodyPr/><a:p><a:r><a:rPr lang="en-US" sz="3200"/><a:t>${text}</a:t></a:r></a:p></p:txBody>` +
    `</p:sp></p:spTree></p:cSld></p:sld>`;
  return zipped({
    "[Content_Types].xml": `<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="${OFFICE}.presentation.main+xml"/>${slides
      .map(
        (_, at) =>
          `<Override PartName="/ppt/slides/slide${String(fileOf(at))}.xml" ContentType="${OFFICE}.slide+xml"/>`,
      )
      .join("")}</Types>`,
    "_rels/.rels": `<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="ppt/presentation.xml"/></Relationships>`,
    "ppt/presentation.xml": `<p:presentation xmlns:p="${P}" xmlns:r="${R}"><p:sldIdLst>${slides
      .map(
        (_, at) =>
          `<p:sldId id="${String(256 + at)}" r:id="rId${String(at)}"/>`,
      )
      .join(
        "",
      )}</p:sldIdLst><p:sldSz cx="9144000" cy="5143500"/></p:presentation>`,
    "ppt/_rels/presentation.xml.rels": `<Relationships xmlns="${PACKAGE}/relationships">${slides
      .map(
        (_, at) =>
          `<Relationship Id="rId${String(at)}" Type="${R}/slide" Target="slides/slide${String(fileOf(at))}.xml"/>`,
      )
      .join("")}</Relationships>`,
    ...Object.fromEntries(
      slides.map((text, at) => [
        `ppt/slides/slide${String(fileOf(at))}.xml`,
        slide(text),
      ]),
    ),
  });
};
