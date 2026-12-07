import { readFileSync } from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import { loadFixtures } from "@/lib/fixtures/load";
import { buildKnowledge, KNOWLEDGE_PATHS, priceSections, type KnowledgeFile } from "@/scripts/knowledge/build";
import type { FaqItem } from "@/scripts/knowledge/faq";
import { CARE_SYMBOLS } from "@/scripts/knowledge/pictures";
import { loadFace, textWidth } from "@/scripts/knowledge/svg-text";

/*
 * The knowledge assets of docs/03 §6.2 (and §1.1's logo), as the build writes them: the
 * PDF price list, the DOCX care guide, the FAQ in Markdown and the pictures — each built
 * from the fixtures, so each must carry the facts the fixtures hold.
 */
const root = process.cwd();
const fixtures = loadFixtures();
const faq = JSON.parse(readFileSync(path.join(root, "data", "faq.json"), "utf8")) as FaqItem[];
const font = (name: string) => new Uint8Array(readFileSync(path.join(root, "assets", "fonts", `${name}.ttf`)));
const fonts = {
  regular: font("Onest-Regular"),
  semibold: font("Onest-SemiBold"),
  tugrik: font("Manrope-Regular"),
  tugrikSemibold: font("Manrope-SemiBold"),
};

let files: KnowledgeFile[];
const bytes = (p: string) => {
  const f = files.find((x) => x.path === p);
  if (!f || f.kind !== "bytes") throw new Error(`${p} missing`);
  return f.bytes;
};
const svgOf = (p: string) => {
  const f = files.find((x) => x.path === p);
  if (!f || f.kind !== "svg") throw new Error(`${p} missing`);
  return f.svg;
};
const decode = (b: Uint8Array) => new TextDecoder().decode(b);
const unxml = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");

beforeAll(async () => {
  files = await buildKnowledge({
    fixtures,
    faq,
    careMarkdown: {
      mn: readFileSync(path.join(root, "data", "pages", "help", "archilgaa.mn.md"), "utf8"),
      en: readFileSync(path.join(root, "data", "pages", "help", "archilgaa.en.md"), "utf8"),
    },
    fonts,
  });
});

describe("the files of docs/03 §6.2", () => {
  it("are all there, at the documented addresses", () => {
    expect(files.map((f) => f.path).sort()).toEqual(Object.values(KNOWLEDGE_PATHS).sort());
    expect(KNOWLEDGE_PATHS).toMatchObject({
      priceList: "docs/tal-une-2026.pdf",
      careGuide: "docs/tal-archilgaa.docx",
      faq: "docs/tal-faq.md",
      sizeWomen: "knowledge/size-chart-women.png",
      sizeMen: "knowledge/size-chart-men.png",
      careSymbols: "knowledge/care-symbols.png",
      storeMap: "knowledge/store-map.png",
      brandMark: "brand/tal-mark.png",
    });
  });

  it("come out byte for byte the same on a second build", async () => {
    const again = await buildKnowledge({
      fixtures,
      faq,
      careMarkdown: {
        mn: readFileSync(path.join(root, "data", "pages", "help", "archilgaa.mn.md"), "utf8"),
        en: readFileSync(path.join(root, "data", "pages", "help", "archilgaa.en.md"), "utf8"),
      },
      fonts,
    });
    for (const f of again) {
      const first = files.find((x) => x.path === f.path)!;
      if (f.kind === "svg") expect(f.svg).toBe((first as { svg: string }).svg);
      else expect(Buffer.from(f.bytes).equals(Buffer.from((first as { bytes: Uint8Array }).bytes))).toBe(true);
    }
  });
});

describe("the price list", () => {
  it("lists exactly the products the feeds list, by category, with sale prices as old prices", () => {
    const sections = priceSections(fixtures);
    const rows = sections.flatMap((s) => s.rows);
    const hidden = new Set(fixtures.categories.filter((c) => c.hidden).map((c) => c.slug));
    const listed = fixtures.products.filter((p) => p.status === "active" && !hidden.has(p.category.split("/")[0]!));
    expect(rows.map((r) => r.sku).sort()).toEqual(listed.map((p) => p.sku).sort());
    expect(rows).toHaveLength(64);
    const gobi = rows.find((r) => r.sku === "TAL-W-SW-003")!;
    expect(gobi).toMatchObject({
      name: "Говийн ноолууран цамц",
      priceMnt: 389000,
      compareAtMnt: 459000,
      sizes: "XS–XL",
    });
    expect(rows.find((r) => r.sku === "TAL-W-SW-001")?.compareAtMnt).toBeNull();
    expect(sections.map((s) => s.title)).not.toContain("Туршилт");
    for (const r of rows) expect(r.priceMnt % 1000).toBe(0);
  });

  it("is a two-page A4 PDF with its title, both faces embedded, readable by another PDF tool", async () => {
    const pdf = await PDFDocument.load(bytes(KNOWLEDGE_PATHS.priceList));
    expect(pdf.getPageCount()).toBe(2);
    expect(pdf.getTitle()).toBe("ТАЛ — Үнийн жагсаалт 2026");
    const [w, h] = [pdf.getPage(0).getWidth(), pdf.getPage(0).getHeight()];
    expect([Math.round(w), Math.round(h)]).toEqual([595, 842]);
    const raw = decode(bytes(KNOWLEDGE_PATHS.priceList));
    // Text is embedded with a ToUnicode map, so Voicollo can read it, ₮ included.
    expect(raw.match(/\/ToUnicode/g)?.length).toBeGreaterThanOrEqual(4);
    expect(raw).toMatch(/Onest-SemiBold/);
    expect(raw).toMatch(/Manrope-Regular/);
  });
});

describe("the care guide", () => {
  it("is a Word document with the care page in both languages and the care answers", async () => {
    const zip = await JSZip.loadAsync(bytes(KNOWLEDGE_PATHS.careGuide));
    expect(Object.keys(zip.files)).toEqual(
      expect.arrayContaining(["[Content_Types].xml", "word/document.xml", "word/styles.xml", "docProps/core.xml"]),
    );
    const doc = unxml((await zip.file("word/document.xml")!.async("string")).replace(/<[^>]+>/g, " "));
    for (const fact of ["30°C-аас хүйтэн", "Хэвтээ байдлаар", "хими цэвэрлэгээнд", "20,000₮", "colder than 30°C"]) {
      expect(doc.replace(/\s+/g, " ")).toContain(fact.replace(/\s+/g, " "));
    }
    for (const q of faq.filter((f) => f.topic === "archilgaa")) {
      expect(doc).toContain(q.q.mn);
      expect(doc).toContain(q.q.en);
    }
    expect(await zip.file("docProps/core.xml")!.async("string")).toContain(
      "<dc:title>ТАЛ — Арчилгааны заавар</dc:title>",
    );
  });
});

describe("the FAQ", () => {
  it("has all 40 questions and answers in Mongolian, then English, by topic", () => {
    const md = decode(bytes(KNOWLEDGE_PATHS.faq));
    expect(faq).toHaveLength(40);
    for (const item of faq) {
      expect(md).toContain(`### ${item.q.mn}\n\n${item.a.mn}`);
      expect(md).toContain(`### ${item.q.en}\n\n${item.a.en}`);
    }
    expect(md.indexOf("## Хүргэлт")).toBeLessThan(md.indexOf("## Буцаалт"));
    expect(md.indexOf(faq[0]!.q.mn)).toBeLessThan(md.indexOf(faq[0]!.q.en));
    // Built before the server knows its address: no domain at all, rather than a wrong one.
    expect(md).not.toMatch(/https?:\/\//);
    expect(md).toContain("9900 0081");
  });
});

describe("the pictures", () => {
  it("size charts carry every size's measurements from the fixtures", () => {
    for (const [key, file] of [
      ["women", KNOWLEDGE_PATHS.sizeWomen],
      ["men", KNOWLEDGE_PATHS.sizeMen],
    ] as const) {
      const chart = fixtures.sizeCharts[key] as unknown as { rows: ({ size: string } & Record<string, unknown>)[] };
      const desc = unxml(/<desc>([\s\S]*?)<\/desc>/.exec(svgOf(file))![1]!);
      for (const row of chart.rows) {
        expect(desc).toContain(`${row.size}: `);
        for (const value of Object.values(row)) {
          if (Array.isArray(value)) expect(desc).toContain(`${value[0]}–${value[1]}`);
        }
      }
    }
  });

  it("the care symbols, the store map and the logo say what they show", () => {
    const care = svgOf(KNOWLEDGE_PATHS.careSymbols);
    for (const s of CARE_SYMBOLS) expect(unxml(care)).toContain(s.mn);
    const map = unxml(svgOf(KNOWLEDGE_PATHS.storeMap));
    for (const store of fixtures.stores) {
      expect(map).toContain(store.name.mn);
      expect(map).toContain(store.address.mn);
    }
    expect(svgOf(KNOWLEDGE_PATHS.brandMark)).toContain("<title>ТАЛ</title>");
  });

  it("render to PNGs of the planned sizes, whatever fonts the machine has", async () => {
    const sizes: Record<string, [number, number]> = {};
    for (const f of files.filter((x) => x.kind === "svg")) {
      const png = await sharp(Buffer.from((f as { svg: string }).svg), { density: 72 })
        .png()
        .toBuffer();
      const meta = await sharp(png).metadata();
      sizes[f.path] = [meta.width!, meta.height!];
      // Outlined text: no <text> element is left for a font lookup.
      expect((f as { svg: string }).svg).not.toContain("<text");
    }
    expect(sizes[KNOWLEDGE_PATHS.brandMark]).toEqual([512, 512]);
    expect(sizes[KNOWLEDGE_PATHS.careSymbols]).toEqual([1600, 1000]);
    expect(sizes[KNOWLEDGE_PATHS.storeMap]).toEqual([1600, 1100]);
    expect(sizes[KNOWLEDGE_PATHS.sizeWomen]![0]).toBe(1600);
  });

  it("draws ₮ from Manrope, the one character Onest lacks", () => {
    const face = loadFace(fonts.regular, fonts.tugrik);
    expect(face.main.hasGlyphForCodePoint(0x20ae)).toBe(false);
    expect(face.fallback.hasGlyphForCodePoint(0x20ae)).toBe(true);
    expect(textWidth(face, "₮", 20)).toBeGreaterThan(5);
    expect(face.main.hasGlyphForCodePoint("ө".codePointAt(0)!)).toBe(true);
    expect(face.main.hasGlyphForCodePoint("ү".codePointAt(0)!)).toBe(true);
  });
});
