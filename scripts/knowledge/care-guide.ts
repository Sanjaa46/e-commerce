import JSZip from "jszip";

/*
 * /media/docs/tal-archilgaa.docx (docs/03 §6.2): the care guide for Voicollo's Documents —
 * the help centre's care page in Mongolian, then in English, with the care answers from
 * the FAQ. A plain WordprocessingML package written by hand (headings, paragraphs, bold,
 * bullets): no Word templates, nothing that varies between builds.
 */

export type CareSource = {
  mn: { markdown: string; faq: { q: string; a: string }[] };
  en: { markdown: string; faq: { q: string; a: string }[] };
};

const FIXED = new Date("2026-12-01T00:00:00Z");

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** `**bold**` inside a line → runs. */
function runs(text: string, base = ""): string {
  return text
    .split(/(\*\*[^*]+\*\*)/)
    .filter(Boolean)
    .map((part) => {
      const bold = part.startsWith("**") && part.endsWith("**");
      const t = bold ? part.slice(2, -2) : part;
      return `<w:r>${bold || base ? `<w:rPr>${bold ? "<w:b/>" : ""}${base}</w:rPr>` : ""}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
    })
    .join("");
}

const para = (style: string | null, inner: string, extra = "") =>
  `<w:p>${style || extra ? `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ""}${extra}</w:pPr>` : ""}${inner}</w:p>`;

function frontMatter(markdown: string): { meta: Record<string, string>; body: string } {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(markdown);
  if (!m) return { meta: {}, body: markdown };
  const meta: Record<string, string> = {};
  for (const line of m[1]!.split("\n")) {
    const i = line.indexOf(":");
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { meta, body: m[2]! };
}

/** The care page's Markdown (## headings, "- " bullets, paragraphs) as Word paragraphs. */
export function markdownParagraphs(markdown: string): string[] {
  const { meta, body } = frontMatter(markdown);
  const out: string[] = [];
  if (meta.title) out.push(para("Title", runs(meta.title)));
  if (meta.description) out.push(para("Subtitle", runs(meta.description)));
  let text: string[] = [];
  const flush = () => {
    if (text.length) out.push(para(null, runs(text.join(" "))));
    text = [];
  };
  for (const raw of body.split("\n")) {
    const line = raw.trim();
    if (!line) flush();
    else if (line.startsWith("## ")) {
      flush();
      out.push(para("Heading2", runs(line.slice(3))));
    } else if (line.startsWith("# ")) {
      flush();
      out.push(para("Heading1", runs(line.slice(2))));
    } else if (/^[-*] /.test(line)) {
      flush();
      out.push(
        para("ListParagraph", runs(line.slice(2)), '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>'),
      );
    } else text.push(line);
  }
  flush();
  return out;
}

function faqParagraphs(title: string, faq: { q: string; a: string }[]): string[] {
  if (!faq.length) return [];
  return [para("Heading2", runs(title)), ...faq.flatMap((f) => [para("Question", runs(f.q)), para(null, runs(f.a))])];
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Onest" w:hAnsi="Onest" w:cs="Onest" w:eastAsia="Onest"/><w:sz w:val="22"/><w:lang w:val="mn-MN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:spacing w:after="80"/></w:pPr><w:rPr><w:rFonts w:ascii="Cormorant Garamond" w:hAnsi="Cormorant Garamond"/><w:sz w:val="52"/><w:color w:val="1B1A24"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:spacing w:after="240"/></w:pPr><w:rPr><w:color w:val="6B655B"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="360" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="280" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/><w:color w:val="8A5A2E"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Question"><w:name w:val="Question"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="160" w:after="40"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="60"/><w:ind w:left="567" w:hanging="283"/></w:pPr></w:style>
</w:styles>`;

const NUMBERING = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="567" w:hanging="283"/></w:pPr></w:lvl></w:abstractNum>
<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
</w:numbering>`;

export async function careGuideDocx(source: CareSource): Promise<Uint8Array> {
  const body = [
    ...markdownParagraphs(source.mn.markdown),
    ...faqParagraphs("Түгээмэл асуулт", source.mn.faq),
    para(null, '<w:r><w:br w:type="page"/></w:r>'),
    ...markdownParagraphs(source.en.markdown),
    ...faqParagraphs("Frequently asked questions", source.en.faq),
  ].join("\n");
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<w:body>
${body}
<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>
</w:body>
</w:document>`;
  const files: Record<string, string> = {
    "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>`,
    "_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>`,
    "word/_rels/document.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>
</Relationships>`,
    "word/document.xml": document,
    "word/styles.xml": STYLES,
    "word/numbering.xml": NUMBERING,
    "docProps/core.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
<dc:title>ТАЛ — Арчилгааны заавар</dc:title>
<dc:subject>Ноолуур, тэмээний ноос, эсгий бүтээгдэхүүнийг угаах, хадгалах заавар</dc:subject>
<dc:creator>ТАЛ</dc:creator>
<dc:language>mn-MN</dc:language>
<dcterms:created xsi:type="dcterms:W3CDTF">${FIXED.toISOString().replace(/\.\d{3}Z$/, "Z")}</dcterms:created>
<dcterms:modified xsi:type="dcterms:W3CDTF">${FIXED.toISOString().replace(/\.\d{3}Z$/, "Z")}</dcterms:modified>
</cp:coreProperties>`,
  };
  const zip = new JSZip();
  // [Content_Types].xml first, as Word expects; fixed dates keep the file byte-stable.
  for (const [name, content] of Object.entries(files)) zip.file(name, content, { date: FIXED, createFolders: false });
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 9 } });
}
