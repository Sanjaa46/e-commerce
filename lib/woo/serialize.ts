import { inStock, isSimple, type FeedProduct, type FeedVariant } from "@/lib/feeds/model";

/*
 * Products and variations in the shape of the WooCommerce REST API v3, as far as
 * Voicollo's connector reads them (docs/03 §2.3). Prices are strings, as WooCommerce
 * sends them; `sale_price` is empty unless the item is on sale.
 */

export const WOO_STATUS = { active: "publish", draft: "draft", hidden: "private" } as const;

const html = (text: string) =>
  `<p>${text.replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c]!)}</p>\n`;

/** `2026-12-05T10:00:00` — WooCommerce's GMT dates carry no zone suffix. */
export const wooDate = (d: Date) => d.toISOString().slice(0, 19);

function prices(priceMnt: number, compareAtMnt: number | null) {
  return {
    price: String(priceMnt),
    regular_price: String(compareAtMnt ?? priceMnt),
    sale_price: compareAtMnt !== null ? String(priceMnt) : "",
    on_sale: compareAtMnt !== null,
  };
}

/** Size, colour, or a gift card's amount (under «Хэмжээ», as in the template files). */
export function variationAttributes(v: FeedVariant): { name: string; option: string }[] {
  const out: { name: string; option: string }[] = [];
  if (v.size ?? v.amount) out.push({ name: "Хэмжээ", option: (v.size ?? v.amount)! });
  if (v.color) out.push({ name: "Өнгө", option: v.color });
  return out;
}

export function wooProduct(p: FeedProduct) {
  const simple = isSimple(p);
  const only = simple ? p.variants[0]! : null;
  const options = (name: string) => [
    ...new Set(
      p.variants.flatMap((v) =>
        variationAttributes(v)
          .filter((a) => a.name === name)
          .map((a) => a.option),
      ),
    ),
  ];
  const firstSentence = /^[^.!?]+[.!?]/.exec(p.description)?.[0] ?? p.description;
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    permalink: p.url,
    date_modified_gmt: wooDate(p.updatedAt),
    type: simple ? "simple" : "variable",
    status: WOO_STATUS[p.status],
    description: html(p.description),
    short_description: html(firstSentence),
    sku: p.sku,
    ...prices(p.priceMnt, p.compareAtMnt),
    // A variable product's stock is counted on its variations.
    manage_stock: only ? only.stock !== null : false,
    stock_quantity: only ? only.stock : null,
    stock_status: inStock(p) ? "instock" : "outofstock",
    categories: [{ id: p.categoryId, name: p.category, slug: p.categorySlug.replace(/\//g, "-") }],
    images: p.images.map((src, i) => ({ id: p.id * 100 + i + 1, src, alt: p.name })),
    attributes: simple
      ? []
      : ["Хэмжээ", "Өнгө"]
          .map((name, i) => ({ id: 0, name, position: i, visible: true, variation: true, options: options(name) }))
          .filter((a) => a.options.length > 0),
    variations: simple ? [] : p.variants.map((v) => v.id),
  };
}

export function wooVariation(p: FeedProduct, v: FeedVariant) {
  return {
    id: v.id,
    sku: v.sku,
    permalink: p.url,
    date_modified_gmt: wooDate(p.updatedAt),
    status: WOO_STATUS[p.status],
    ...prices(v.priceMnt, v.compareAtMnt),
    manage_stock: v.stock !== null,
    stock_quantity: v.stock,
    stock_status: v.stock === null || v.stock > 0 ? "instock" : "outofstock",
    attributes: variationAttributes(v).map((a) => ({ id: 0, ...a })),
  };
}

export type WooProduct = ReturnType<typeof wooProduct>;
