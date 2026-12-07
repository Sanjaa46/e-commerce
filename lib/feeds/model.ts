/*
 * One product as the machine paths see it, and the rules they share (docs/03 §2.2):
 * whole tugrik; an old price only when above the price; untracked stock (null) is
 * left out rather than guessed; a product with a single option-less variant whose SKU
 * is the product's is published as a simple product.
 */

export type FeedVariant = {
  id: number;
  sku: string;
  priceMnt: number;
  compareAtMnt: number | null;
  /** null: stock is not counted (gift cards, the classic scarf). */
  stock: number | null;
  options: Record<string, string>;
  size: string | null;
  color: string | null;
  amount: string | null;
};

export type FeedProduct = {
  id: number;
  sku: string;
  slug: string;
  name: string;
  brand: string;
  /** «Эмэгтэй > Цамц» */
  category: string;
  categorySlug: string;
  /** A stable number for the category (its place in the category list), for the WooCommerce mock. */
  categoryId: number;
  description: string;
  material: string;
  url: string;
  status: "active" | "hidden" | "draft";
  priceMnt: number;
  compareAtMnt: number | null;
  images: string[];
  updatedAt: Date;
  variants: FeedVariant[];
};

/** A single variant without options that carries the product's own SKU. */
export function isSimple(p: FeedProduct): boolean {
  const only = p.variants.length === 1 ? p.variants[0]! : null;
  return Boolean(only && only.sku === p.sku && Object.keys(only.options).length === 0);
}

/** Total of the counted stock; null when nothing is counted. */
export function totalStock(p: FeedProduct): number | null {
  const counted = p.variants.filter((v) => v.stock !== null);
  return counted.length ? counted.reduce((n, v) => n + v.stock!, 0) : null;
}

/** In stock unless every counted variant is at 0 (uncounted stock is always available). */
export function inStock(p: FeedProduct): boolean {
  return p.variants.some((v) => v.stock === null || v.stock > 0);
}
