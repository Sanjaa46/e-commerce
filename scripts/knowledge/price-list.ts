import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";

/*
 * /media/docs/tal-une-2026.pdf (docs/03 §6.2): the price list for Voicollo's Documents.
 * Every listed product with its code, name, sizes, price and — when on sale — the old
 * price, grouped by category. Onest draws the text and Manrope the ₮ sign, which Onest
 * lacks (D-003); both are embedded as subsets, so the file reads the same everywhere and
 * its text can be extracted (Voicollo reads documents as text).
 */

export type PriceRow = {
  sku: string;
  name: string;
  sizes: string | null;
  priceMnt: number;
  compareAtMnt: number | null;
};

export type PriceSection = { title: string; rows: PriceRow[] };

export type PriceListInput = {
  sections: PriceSection[];
  siteUrl: string;
  phone: string;
  stores: string[];
  fonts: { regular: Uint8Array; semibold: Uint8Array; tugrik: Uint8Array; tugrikSemibold: Uint8Array };
};

const INK = rgb(0x1b / 255, 0x1a / 255, 0x24 / 255);
const STONE = rgb(0x6b / 255, 0x65 / 255, 0x5b / 255);
const CAMEL = rgb(0x8a / 255, 0x5a / 255, 0x2e / 255);
const LINE = rgb(0xdc / 255, 0xd3 / 255, 0xc4 / 255);

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = 48;

export const formatAmount = (mnt: number) => `${mnt.toLocaleString("en-US")}₮`;

type Face = { text: PDFFont; tugrik: PDFFont };

/** Text with ₮ drawn in the tugrik face: runs split on the sign. */
function runs(text: string) {
  return text.split(/(₮)/).filter(Boolean);
}

function width(text: string, size: number, face: Face) {
  return runs(text).reduce((w, r) => w + (r === "₮" ? face.tugrik : face.text).widthOfTextAtSize(r, size), 0);
}

function draw(page: PDFPage, text: string, x: number, y: number, size: number, face: Face, color = INK) {
  let at = x;
  for (const r of runs(text)) {
    const font = r === "₮" ? face.tugrik : face.text;
    page.drawText(r, { x: at, y, size, font, color });
    at += font.widthOfTextAtSize(r, size);
  }
}

/** Cut text to fit a column, with an ellipsis. */
function fit(text: string, max: number, size: number, face: Face) {
  if (width(text, size, face) <= max) return text;
  let cut = text;
  while (cut.length > 1 && width(`${cut}…`, size, face) > max) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

export async function priceListPdf(input: PriceListInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const regular: Face = {
    text: await doc.embedFont(input.fonts.regular, { subset: true }),
    tugrik: await doc.embedFont(input.fonts.tugrik, { subset: true }),
  };
  const bold: Face = {
    text: await doc.embedFont(input.fonts.semibold, { subset: true }),
    tugrik: await doc.embedFont(input.fonts.tugrikSemibold, { subset: true }),
  };
  doc.setTitle("ТАЛ — Үнийн жагсаалт 2026");
  doc.setSubject("Ноолуур, эсгий бүтээгдэхүүний үнэ, хэмжээ, код");
  doc.setAuthor("ТАЛ");
  doc.setLanguage("mn");
  doc.setKeywords(["ТАЛ", "үнэ", "ноолуур", "эсгий", "price list"]);
  doc.setProducer("ТАЛ test shop");
  doc.setCreator("ТАЛ test shop");
  // A fixed date keeps the file byte-stable between builds.
  const fixed = new Date("2026-12-01T00:00:00Z");
  doc.setCreationDate(fixed);
  doc.setModificationDate(fixed);

  // 499 pt between the margins; the two amount columns fit 9,999,999₮ without cutting.
  const columns = [
    { key: "sku", title: "Код", x: MARGIN, w: 96 },
    { key: "name", title: "Нэр", x: MARGIN + 100, w: 178 },
    { key: "sizes", title: "Хэмжээ", x: MARGIN + 282, w: 68 },
    { key: "price", title: "Үнэ", x: MARGIN + 354, w: 68, right: true },
    { key: "old", title: "Хуучин үнэ", x: MARGIN + 430, w: 69, right: true },
  ] as const;
  const right = (c: (typeof columns)[number]) => c.x + c.w;

  const pages: PDFPage[] = [];
  let page!: PDFPage;
  let y = 0;
  const newPage = (first: boolean) => {
    page = doc.addPage([A4.width, A4.height]);
    pages.push(page);
    y = A4.height - MARGIN;
    if (first) {
      draw(page, "ТАЛ", MARGIN, y - 18, 22, bold, CAMEL);
      draw(page, "Үнийн жагсаалт 2026", MARGIN + 58, y - 18, 22, bold);
      y -= 40;
      draw(page, "Ноолуур, эсгий бүтээгдэхүүн. Үнэ төгрөгөөр, НӨАТ орсон.", MARGIN, y, 10, regular, STONE);
      y -= 14;
      draw(
        page,
        `Хямдралтай барааны хуучин үнийг баруун талд харууллаа. ${input.siteUrl}`,
        MARGIN,
        y,
        10,
        regular,
        STONE,
      );
      y -= 24;
    } else {
      draw(page, "ТАЛ · Үнийн жагсаалт 2026", MARGIN, y - 10, 10, regular, STONE);
      y -= 28;
    }
  };
  const header = () => {
    for (const c of columns) {
      const t = c.title;
      draw(page, t, "right" in c ? right(c) - width(t, 8.5, bold) : c.x, y, 8.5, bold, STONE);
    }
    y -= 6;
    page.drawLine({ start: { x: MARGIN, y }, end: { x: A4.width - MARGIN, y }, thickness: 0.6, color: LINE });
    y -= 13;
  };

  newPage(true);
  for (const section of input.sections) {
    if (y < MARGIN + 90) newPage(false);
    draw(page, section.title, MARGIN, y, 13, bold);
    y -= 18;
    header();
    for (const row of section.rows) {
      if (y < MARGIN + 30) {
        newPage(false);
        draw(page, `${section.title} (үргэлжлэл)`, MARGIN, y, 11, bold);
        y -= 16;
        header();
      }
      const cells: Record<(typeof columns)[number]["key"], string> = {
        sku: row.sku,
        name: row.name,
        sizes: row.sizes ?? "—",
        price: formatAmount(row.priceMnt),
        old: row.compareAtMnt ? formatAmount(row.compareAtMnt) : "",
      };
      for (const c of columns) {
        const amount = c.key === "price" || c.key === "old";
        const text = amount ? cells[c.key] : fit(cells[c.key], c.w, 9.5, regular);
        const color = c.key === "old" || c.key === "sku" ? STONE : INK;
        const face = c.key === "price" ? bold : regular;
        draw(page, text, "right" in c ? right(c) - width(text, 9.5, face) : c.x, y, 9.5, face, color);
      }
      y -= 15;
    }
    y -= 14;
  }

  const footer = `${input.stores.join(" · ")} · Утас ${input.phone}`;
  pages.forEach((p, i) => {
    p.drawLine({
      start: { x: MARGIN, y: MARGIN - 12 },
      end: { x: A4.width - MARGIN, y: MARGIN - 12 },
      thickness: 0.6,
      color: LINE,
    });
    draw(p, fit(footer, A4.width - 2 * MARGIN - 50, 8, regular), MARGIN, MARGIN - 26, 8, regular, STONE);
    const n = `${i + 1} / ${pages.length}`;
    draw(p, n, A4.width - MARGIN - width(n, 8, regular), MARGIN - 26, 8, regular, STONE);
  });
  return doc.save({ useObjectStreams: false });
}
