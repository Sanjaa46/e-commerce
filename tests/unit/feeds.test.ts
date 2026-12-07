import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import ExcelJS from "exceljs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/*
 * Contract: docs/03 §2.1–2.2 — the product feeds and Voicollo's template files, read
 * through the real route handlers against a freshly seeded database.
 */
const dir = mkdtempSync(path.join(tmpdir(), "tal-feeds-"));
process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
process.env.FEED_TOKEN = "feed_test_token_0123456789";
const SITE = "https://shop-test.example.mn";

const { closeDb, getDb } = await import("@/lib/db/client");
const { migrateDatabase } = await import("@/lib/db/bootstrap");
const { seedDatabase } = await import("@/lib/seed/seed");
const { inboundCalls } = await import("@/lib/db/schema");
const { LAB_SETTING, writeLabSetting } = await import("@/lib/lab/settings");
const { TEMPLATE_COLUMNS, TEMPLATE_MAX_BYTES, TEMPLATE_MAX_ROWS } = await import("@/lib/feeds/formats");
const routes = {
  json: await import("@/app/feeds/products.json/route"),
  merchant: await import("@/app/feeds/merchant.xml/route"),
  atom: await import("@/app/feeds/products.atom/route"),
  csv: await import("@/app/feeds/products.csv/route"),
  xlsx: await import("@/app/feeds/products.xlsx/route"),
  stock: await import("@/app/feeds/stock.json/route"),
  private: await import("@/app/feeds/private/products.json/route"),
  html: await import("@/app/feeds/broken/html/route"),
  empty: await import("@/app/feeds/broken/empty/route"),
  half: await import("@/app/feeds/broken/half/route"),
  slow: await import("@/app/feeds/broken/slow/route"),
};

const get = (route: { GET: (r: Request) => Promise<Response> }, path: string, init?: RequestInit) =>
  route.GET(new Request(`${SITE}${path}`, init));

type Item = Record<string, unknown> & {
  sku: string;
  price_mnt: number;
  compare_at_price_mnt?: number;
  images: string[];
  variants?: { sku: string; price_mnt: number; stock?: number; options: Record<string, string> }[];
};
let products: Item[] = [];

beforeAll(async () => {
  await migrateDatabase();
  await seedDatabase({ now: new Date("2026-12-05T06:00:00Z") });
  products = ((await (await get(routes.json, "/feeds/products.json")).json()) as { products: Item[] }).products;
});

afterAll(() => {
  closeDb();
  rmSync(dir, { recursive: true, force: true });
});

/** Balanced tags and no bare ampersands: enough to know our generated XML is well formed. */
function wellFormed(xml: string): boolean {
  if (/&(?!(lt|gt|amp|apos|quot);)/.test(xml)) return false;
  const stack: string[] = [];
  for (const [, close, name, selfClosing] of xml.matchAll(/<(\/?)([\w:]+)[^>]*?(\/?)>/g)) {
    if (selfClosing) continue;
    if (close) {
      if (stack.pop() !== name) return false;
    } else stack.push(name!);
  }
  return stack.length === 0;
}

/** RFC 4180 rows. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
      } else {
        field += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\r" && text[i + 1] === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i++;
    } else {
      field += c;
    }
  }
  return rows;
}

describe("/feeds/products.json (docs/03 §2.2)", () => {
  it("lists all 70 products as { products: [ … ] }, served as JSON and never cached", async () => {
    const res = await get(routes.json, "/feeds/products.json");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(products).toHaveLength(70);
  });

  it("matches the documented item for the Gobi sweater", () => {
    const gobi = products.find((p) => p.sku === "TAL-W-SW-003")!;
    expect(gobi).toMatchObject({
      sku: "TAL-W-SW-003",
      name: "Говийн ноолууран цамц",
      brand: "ТАЛ",
      category: "Эмэгтэй > Цамц",
      url: `${SITE}/product/goviin-noolooran-tsamts`,
      status: "active",
      price_mnt: 389000,
      compare_at_price_mnt: 459000,
    });
    expect(gobi.images.slice(0, 2)).toEqual([
      `${SITE}/media/products/TAL-W-SW-003-1.jpg`,
      `${SITE}/media/products/TAL-W-SW-003-2.jpg`,
    ]);
    expect(gobi.variants).toContainEqual({
      sku: "TAL-W-SW-003-CAM-M",
      price_mnt: 389000,
      stock: 2,
      options: { size: "M", color: "Тэмээн" },
    });
    expect(gobi.variants).toContainEqual(
      expect.objectContaining({ sku: "TAL-W-SW-003-CAM-L", stock: 0, options: { size: "L", color: "Тэмээн" } }),
    );
  });

  it("uses only the keys Voicollo reads, whole tugrik, and an old price only above the price", () => {
    const keys = new Set([
      "sku",
      "name",
      "brand",
      "category",
      "description",
      "url",
      "status",
      "price_mnt",
      "compare_at_price_mnt",
      "stock",
      "images",
      "variants",
    ]);
    for (const p of products) {
      for (const k of Object.keys(p)) expect(keys.has(k), `${p.sku}.${k}`).toBe(true);
      expect(Number.isInteger(p.price_mnt)).toBe(true);
      if (p.compare_at_price_mnt !== undefined) expect(p.compare_at_price_mnt).toBeGreaterThan(p.price_mnt);
      for (const image of p.images) expect(image.startsWith(`${SITE}/media/products/`)).toBe(true);
      for (const v of p.variants ?? []) {
        expect(Object.keys(v).sort()).toEqual(expect.arrayContaining(["options", "price_mnt", "sku"]));
        expect(Number.isInteger(v.price_mnt)).toBe(true);
        if (v.stock !== undefined) expect(Number.isInteger(v.stock) && v.stock >= 0).toBe(true);
      }
    }
  });

  it("every SKU is unique; a product with one option-less variant is published as a simple product", () => {
    const skus = products.flatMap((p) => [p.sku, ...(p.variants ?? []).map((v) => v.sku)]);
    expect(new Set(skus).size).toBe(skus.length);
    const scarf = products.find((p) => p.sku === "TAL-A-SC-001")!;
    expect(scarf.variants).toBeUndefined();
    expect(scarf).not.toHaveProperty("stock"); // untracked: never invented
    const giftCard = products.find((p) => p.sku === "TAL-G-GC-001")!;
    expect(giftCard.variants!.map((v) => [v.price_mnt, v.options.amount])).toEqual([
      [50000, "50,000₮"],
      [100000, "100,000₮"],
      [200000, "200,000₮"],
      [500000, "500,000₮"],
    ]);
  });

  it("carries each product's status; drafts and hidden ones are listed as such", () => {
    expect(
      products
        .filter((p) => p.status !== "active")
        .map((p) => p.status)
        .sort(),
    ).toEqual(["draft", "draft", "hidden", "hidden", "hidden"]);
  });
});

describe("/feeds/merchant.xml and /feeds/products.atom", () => {
  it("RSS: the documented item, a sale price as price + sale price, only products on sale in the shop", async () => {
    const res = await get(routes.merchant, "/feeds/merchant.xml");
    expect(res.headers.get("content-type")).toBe("application/rss+xml; charset=utf-8");
    const xml = await res.text();
    expect(wellFormed(xml)).toBe(true);
    expect(xml).toContain('<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">');
    const items = xml.match(/<item>[\s\S]*?<\/item>/g)!;
    expect(items).toHaveLength(65);
    const gobi = items.find((i) => i.includes("<g:id>TAL-W-SW-003</g:id>"))!;
    for (const line of [
      "<g:title>Говийн ноолууран цамц</g:title>",
      `<g:link>${SITE}/product/goviin-noolooran-tsamts</g:link>`,
      `<g:image_link>${SITE}/media/products/TAL-W-SW-003-1.jpg</g:image_link>`,
      `<g:additional_image_link>${SITE}/media/products/TAL-W-SW-003-2.jpg</g:additional_image_link>`,
      "<g:price>459000.00 MNT</g:price>",
      "<g:sale_price>389000.00 MNT</g:sale_price>",
      "<g:availability>in_stock</g:availability>",
      "<g:brand>ТАЛ</g:brand>",
      "<g:product_type>Эмэгтэй &gt; Цамц</g:product_type>",
    ])
      expect(gobi).toContain(line);
    const quantity = Number(/<g:quantity>(\d+)<\/g:quantity>/.exec(gobi)![1]);
    const json = products.find((p) => p.sku === "TAL-W-SW-003")!;
    expect(quantity).toBe(json.variants!.reduce((n, v) => n + (v.stock ?? 0), 0));
    for (const item of items) {
      for (const [, amount] of item.matchAll(/<g:(?:sale_)?price>([^<]+)</g)) expect(amount).toMatch(/^\d+\.00 MNT$/);
    }
  });

  it("RSS: a sold-out product is out_of_stock with quantity 0", async () => {
    const xml = await (await get(routes.merchant, "/feeds/merchant.xml")).text();
    const coat = xml
      .match(/<item>[\s\S]*?<\/item>/g)!
      .find((i) => i.includes("<g:link>" + SITE + "/product/temeen-palto-nuudel</g:link>"))!;
    expect(coat).toContain("<g:availability>out_of_stock</g:availability>");
    expect(coat).toContain("<g:quantity>0</g:quantity>");
  });

  it("Atom: the same 65 entries with g: fields", async () => {
    const res = await get(routes.atom, "/feeds/products.atom");
    expect(res.headers.get("content-type")).toBe("application/atom+xml; charset=utf-8");
    const xml = await res.text();
    expect(wellFormed(xml)).toBe(true);
    expect(xml).toContain('<feed xmlns="http://www.w3.org/2005/Atom" xmlns:g="http://base.google.com/ns/1.0">');
    const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g)!;
    expect(entries).toHaveLength(65);
    for (const e of entries.slice(0, 5))
      for (const tag of ["id", "title", "updated", "summary", "g:id", "g:price"]) expect(e).toContain(`<${tag}>`);
  });
});

describe("Voicollo's template columns: CSV and Excel (docs/03 §2.1)", () => {
  it("CSV: the documented header, one row per variant sharing «Бүтээгдэхүүний код», within the limits", async () => {
    const res = await get(routes.csv, "/feeds/products.csv");
    expect(res.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    const text = await res.text();
    expect(new TextEncoder().encode(text).length).toBeLessThanOrEqual(TEMPLATE_MAX_BYTES);
    const [header, ...rows] = parseCsv(text);
    expect(header).toEqual([...TEMPLATE_COLUMNS]);
    expect(rows).toHaveLength(581);
    expect(rows.length).toBeLessThanOrEqual(TEMPLATE_MAX_ROWS);
    const gobiM = rows.find((r) => r[0] === "TAL-W-SW-003-CAM-M")!;
    expect(gobiM.slice(0, 7)).toEqual([
      "TAL-W-SW-003-CAM-M",
      "TAL-W-SW-003",
      "Говийн ноолууран цамц",
      "389000",
      "459000",
      "2",
      "Эмэгтэй > Цамц",
    ]);
    expect(gobiM[9]).toBe("M");
    expect(gobiM[10]).toBe("Тэмээн");
    expect(gobiM[11]!.split(",")[0]).toBe(`${SITE}/media/products/TAL-W-SW-003-1.jpg`);
    expect(gobiM[13]).toBe("active");
    // Descriptions with commas and quotes survive the round trip.
    expect(rows.every((r) => r.length === TEMPLATE_COLUMNS.length)).toBe(true);
  });

  it("Excel: the same header and rows, prices as numbers", async () => {
    const res = await get(routes.xlsx, "/feeds/products.xlsx");
    expect(res.headers.get("content-type")).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    const bytes = await res.arrayBuffer();
    expect(bytes.byteLength).toBeLessThanOrEqual(TEMPLATE_MAX_BYTES);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(bytes);
    const sheet = workbook.worksheets[0]!;
    expect((sheet.getRow(1).values as unknown[]).slice(1)).toEqual([...TEMPLATE_COLUMNS]);
    expect(sheet.actualRowCount).toBe(582);
    const row = sheet.getRows(2, 581)!.find((r) => r.getCell(1).value === "TAL-W-SW-003-CAM-M")!;
    expect(row.getCell(4).value).toBe(389000);
    expect(row.getCell(5).value).toBe(459000);
    expect(row.getCell(6).value).toBe(2);
  });
});

describe("/feeds/stock.json and /feeds/private/products.json", () => {
  it("stock: only { sku, stock } for every counted SKU", async () => {
    const stock = (await (await get(routes.stock, "/feeds/stock.json")).json()) as { sku: string; stock: number }[];
    expect(stock).toHaveLength(575); // 581 SKUs less the 6 whose stock is not counted
    for (const s of stock) expect(Object.keys(s)).toEqual(["sku", "stock"]);
    expect(stock).toContainEqual({ sku: "TAL-W-SW-003-CAM-M", stock: 2 });
    expect(stock).toContainEqual({ sku: "TAL-W-SW-003-CAM-L", stock: 0 });
    expect(stock.some((s) => s.sku.startsWith("TAL-G-GC-001"))).toBe(false);
  });

  it("private: 401 without or with a wrong X-Feed-Token; the full feed with the right one", async () => {
    expect((await get(routes.private, "/feeds/private/products.json")).status).toBe(401);
    const wrong = await get(routes.private, "/feeds/private/products.json", { headers: { "x-feed-token": "nope" } });
    expect(wrong.status).toBe(401);
    expect(await wrong.json()).toEqual({ error: expect.stringContaining("X-Feed-Token") });
    const ok = await get(routes.private, "/feeds/private/products.json", {
      headers: { "x-feed-token": process.env.FEED_TOKEN! },
    });
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as { products: unknown[] }).products).toHaveLength(70);
  });
});

describe("broken feeds Voicollo must survive", () => {
  it("an HTML page, an empty list, and too little of the catalog", async () => {
    const html = await get(routes.html, "/feeds/broken/html");
    expect(html.status).toBe(200);
    expect(html.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(await html.text()).toMatch(/^<!doctype html>/);
    expect(await (await get(routes.empty, "/feeds/broken/empty")).json()).toEqual({ products: [] });
    const half = ((await (await get(routes.half, "/feeds/broken/half")).json()) as { products: unknown[] }).products;
    // More than half of the 70 would go, which Voicollo must refuse to hide.
    expect(70 - half.length).toBeGreaterThan(35);
    expect(half.length).toBeGreaterThan(0);
  });

  it("the slow feed has not answered after a second (it waits 60 s), and stops when the reader gives up", async () => {
    const controller = new AbortController();
    const pending = get(routes.slow, "/feeds/broken/slow", { signal: controller.signal });
    const first = await Promise.race([
      pending.then(() => "answered"),
      new Promise((r) => setTimeout(() => r("waiting"), 1000)),
    ]);
    expect(first).toBe("waiting");
    controller.abort();
    expect((await pending).status).toBe(200);
  });

  it("/lab can break the main feed on purpose", async () => {
    await writeLabSetting(LAB_SETTING.feedBreak, "error");
    try {
      expect((await get(routes.json, "/feeds/products.json")).status).toBe(500);
    } finally {
      await writeLabSetting(LAB_SETTING.feedBreak, null);
    }
    expect((await get(routes.json, "/feeds/products.json")).status).toBe(200);
  });
});

describe("every read is logged for /lab (docs/03 §0)", () => {
  it("with path, status and how the token fared — never the token itself", async () => {
    const rows = await getDb().select().from(inboundCalls).all();
    expect(rows.every((r) => r.channel === "feed")).toBe(true);
    expect(rows.some((r) => r.path === "/feeds/merchant.xml" && r.status === 200)).toBe(true);
    const auth = rows.filter((r) => r.path === "/feeds/private/products.json").map((r) => r.auth);
    expect(auth).toEqual(expect.arrayContaining(["missing", "wrong", "ok"]));
    expect(JSON.stringify(rows)).not.toContain(process.env.FEED_TOKEN!);
    expect(rows.find((r) => r.note === "broken on purpose: error")?.status).toBe(500);
  });
});
