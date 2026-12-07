import { inStock, isSimple, totalStock, type FeedProduct } from "./model";

/*
 * The feed formats of docs/03 §2.2 as pure functions of the catalog, so the contract
 * tests can hold them to Voicollo's rules without a server.
 */

// ── JSON: { "products": [ … ] } ──────────────────────────────────────────────

export function jsonItem(p: FeedProduct): Record<string, unknown> {
  const item: Record<string, unknown> = {
    sku: p.sku,
    name: p.name,
    brand: p.brand,
    category: p.category,
    description: p.description,
    url: p.url,
    status: p.status,
    price_mnt: p.priceMnt,
  };
  if (p.compareAtMnt !== null) item.compare_at_price_mnt = p.compareAtMnt;
  if (isSimple(p)) {
    const stock = p.variants[0]!.stock;
    if (stock !== null) item.stock = stock;
  }
  item.images = p.images;
  if (!isSimple(p)) {
    item.variants = p.variants.map((v) => {
      const variant: Record<string, unknown> = { sku: v.sku, price_mnt: v.priceMnt };
      if (v.stock !== null) variant.stock = v.stock;
      variant.options = v.options;
      return variant;
    });
  }
  return item;
}

export function jsonFeed(products: FeedProduct[]): { products: Record<string, unknown>[] } {
  return { products: products.map(jsonItem) };
}

/** `[{ "sku", "stock" }]` for every counted SKU: partial updates leave everything else alone. */
export function stockFeed(products: FeedProduct[]): { sku: string; stock: number }[] {
  return products.flatMap((p) =>
    p.variants.filter((v) => v.stock !== null).map((v) => ({ sku: v.sku, stock: v.stock! })),
  );
}

// ── XML: Google Merchant RSS 2.0 and Atom, with g: fields ────────────────────

const XML_ESCAPES: Record<string, string> = { "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" };
export function xmlText(value: string): string {
  // Drop characters XML 1.0 cannot carry at all, then escape markup.
  return value
    .replace(/[^\u0009\u000A\u000D -퟿-�\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/[<>&'"]/g, (c) => XML_ESCAPES[c]!);
}

/** `459000.00 MNT`: whole tugrik with the two decimals Merchant feeds write. */
export function merchantMoney(mnt: number): string {
  return `${Math.round(mnt)}.00 MNT`;
}

/** The g: fields of one product. On sale, `g:price` is the old price and `g:sale_price` the price. */
function merchantFields(p: FeedProduct, indent: string): string[] {
  const g = (name: string, value: string | number) => `${indent}<g:${name}>${xmlText(String(value))}</g:${name}>`;
  const lines = [g("id", p.sku), g("title", p.name), g("description", p.description), g("link", p.url)];
  if (p.images[0]) lines.push(g("image_link", p.images[0]));
  for (const image of p.images.slice(1, 11)) lines.push(g("additional_image_link", image));
  if (p.compareAtMnt !== null)
    lines.push(g("price", merchantMoney(p.compareAtMnt)), g("sale_price", merchantMoney(p.priceMnt)));
  else lines.push(g("price", merchantMoney(p.priceMnt)));
  lines.push(g("availability", inStock(p) ? "in_stock" : "out_of_stock"));
  const quantity = totalStock(p);
  if (quantity !== null) lines.push(g("quantity", inStock(p) ? quantity : 0));
  lines.push(g("brand", p.brand), g("product_type", p.category));
  return lines;
}

/**
 * RSS 2.0. Only products on sale in the shop are listed: these formats have no status,
 * and Voicollo hides what a feed stops listing.
 */
export function merchantXml(
  products: FeedProduct[],
  site: { url: string; title: string; description: string },
): string {
  const items = products
    .filter((p) => p.status === "active")
    .map((p) => ["    <item>", ...merchantFields(p, "      "), "    </item>"].join("\n"));
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
    "  <channel>",
    `    <title>${xmlText(site.title)}</title>`,
    `    <link>${xmlText(site.url)}</link>`,
    `    <description>${xmlText(site.description)}</description>`,
    ...items,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}

export function productsAtom(
  products: FeedProduct[],
  site: { url: string; self: string; title: string; updated: Date },
): string {
  const entries = products
    .filter((p) => p.status === "active")
    .map((p) =>
      [
        "  <entry>",
        `    <id>${xmlText(p.url)}</id>`,
        `    <title>${xmlText(p.name)}</title>`,
        `    <link href="${xmlText(p.url)}"/>`,
        `    <updated>${p.updatedAt.toISOString()}</updated>`,
        `    <summary>${xmlText(p.description)}</summary>`,
        ...merchantFields(p, "    "),
        "  </entry>",
      ].join("\n"),
    );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom" xmlns:g="http://base.google.com/ns/1.0">',
    `  <title>${xmlText(site.title)}</title>`,
    `  <link rel="self" href="${xmlText(site.self)}"/>`,
    `  <link rel="alternate" href="${xmlText(site.url)}"/>`,
    `  <id>${xmlText(site.self)}</id>`,
    `  <updated>${site.updated.toISOString()}</updated>`,
    ...entries,
    "</feed>",
    "",
  ].join("\n");
}

// ── Voicollo's template columns: CSV and Excel (docs/03 §2.1) ────────────────

export const TEMPLATE_COLUMNS = [
  "Код",
  "Бүтээгдэхүүний код",
  "Нэр",
  "Үнэ",
  "Хуучин үнэ",
  "Үлдэгдэл",
  "Ангилал",
  "Брэнд",
  "Тайлбар",
  "Хэмжээ",
  "Өнгө",
  "Зураг",
  "Холбоос",
  "Төлөв",
  "Сонголт: Материал",
] as const;
export type TemplateCell = string | number | null;

/** Limits Voicollo's upload enforces. */
export const TEMPLATE_MAX_ROWS = 2000;
export const TEMPLATE_MAX_BYTES = 5 * 1024 * 1024;

/**
 * One row per variant; a product's rows share «Бүтээгдэхүүний код». A gift card's
 * amount goes under «Хэмжээ» (the template has no other option column for it); pictures
 * are absolute addresses joined by commas.
 */
export function templateRows(products: FeedProduct[]): TemplateCell[][] {
  return products.flatMap((p) =>
    p.variants.map((v) => [
      v.sku,
      p.sku,
      p.name,
      v.priceMnt,
      v.compareAtMnt,
      v.stock,
      p.category,
      p.brand,
      p.description,
      v.size ?? v.amount,
      v.color,
      p.images.join(","),
      p.url,
      p.status,
      p.material,
    ]),
  );
}

/** RFC 4180: comma-separated, CRLF lines, fields quoted when they need it. */
export function toCsv(header: readonly string[], rows: TemplateCell[][]): string {
  const field = (value: TemplateCell) => {
    const text = value === null ? "" : String(value);
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [header, ...rows].map((row) => row.map(field).join(",")).join("\r\n") + "\r\n";
}
