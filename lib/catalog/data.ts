import "server-only";
import { readdirSync } from "node:fs";
import path from "node:path";
import { asc, sql } from "drizzle-orm";
import { cache } from "react";
import { getDb } from "@/lib/db/client";
import { categories, productImages, products, reviews, variants } from "@/lib/db/schema";
import type { Locale } from "@/lib/i18n/config";
import { matchesQuery, searchScore } from "./search";

/*
 * The storefront's view of the catalog. One snapshot per request (React cache),
 * read from the database the seed fills — the same rows the feeds, the Woo API
 * and the tools read (docs/04: one source of truth). 70 products fit in memory,
 * so filtering, facets and search happen here rather than in SQL.
 */

export const NEW_DAYS = 30;
export const PAGE_SIZE = 24;
export const LOW_STOCK_MAX = 5;

type ProductRow = typeof products.$inferSelect;
type VariantRow = typeof variants.$inferSelect;
type ImageRow = typeof productImages.$inferSelect;
type CategoryRow = typeof categories.$inferSelect;

export type CatalogProduct = ProductRow & {
  variants: VariantRow[];
  images: ImageRow[];
  rating: { average: number; count: number } | null;
};

export type Snapshot = {
  products: CatalogProduct[];
  bySlug: Map<string, CatalogProduct>;
  categories: CategoryRow[];
  categoryBySlug: Map<string, CategoryRow>;
};

/** Media files that exist; a listed picture whose file is missing is left out of pages. */
let mediaFiles: Set<string> | null = null;
function existingMedia(): Set<string> {
  if (mediaFiles && process.env.NODE_ENV === "production") return mediaFiles;
  try {
    mediaFiles = new Set(readdirSync(path.join(process.cwd(), "public", "media", "products")));
  } catch {
    mediaFiles = new Set();
  }
  return mediaFiles;
}

export const getSnapshot = cache(async (): Promise<Snapshot> => {
  const db = getDb();
  const [productRows, variantRows, imageRows, categoryRows, ratingRows] = await Promise.all([
    db.select().from(products),
    db.select().from(variants).orderBy(asc(variants.sort)),
    db.select().from(productImages).orderBy(asc(productImages.sort)),
    db.select().from(categories).orderBy(asc(categories.sort)),
    db
      .select({
        productId: reviews.productId,
        average: sql<number>`avg(${reviews.rating})`,
        count: sql<number>`count(*)`,
      })
      .from(reviews)
      .groupBy(reviews.productId),
  ]);
  const media = existingMedia();
  const byProduct = <T extends { productId: number }>(rows: T[]) => {
    const map = new Map<number, T[]>();
    for (const row of rows) map.set(row.productId, [...(map.get(row.productId) ?? []), row]);
    return map;
  };
  const variantMap = byProduct(variantRows);
  const imageMap = byProduct(imageRows.filter((img) => media.size === 0 || media.has(path.basename(img.path))));
  const ratingMap = new Map(
    ratingRows.map((r) => [r.productId, { average: Number(r.average), count: Number(r.count) }]),
  );
  const list = productRows.map((p) => ({
    ...p,
    variants: variantMap.get(p.id) ?? [],
    images: imageMap.get(p.id) ?? [],
    rating: ratingMap.get(p.id) ?? null,
  }));
  return {
    products: list,
    bySlug: new Map(list.map((p) => [p.slug, p])),
    categories: categoryRows,
    categoryBySlug: new Map(categoryRows.map((c) => [c.slug, c])),
  };
});

// ───────────────────────── Derived facts ─────────────────────────

export function isListed(p: CatalogProduct, snapshot: Snapshot): boolean {
  if (p.status !== "active") return false;
  const category = snapshot.categoryBySlug.get(p.categorySlug);
  const parent = category?.parentSlug ? snapshot.categoryBySlug.get(category.parentSlug) : undefined;
  return !category?.hidden && !parent?.hidden;
}

export function unitPrice(p: Pick<CatalogProduct, "priceMnt">, v: Pick<VariantRow, "priceMnt">): number {
  return v.priceMnt ?? p.priceMnt;
}

export function priceRange(p: CatalogProduct): { min: number; max: number } {
  const prices = p.variants.length ? p.variants.map((v) => unitPrice(p, v)) : [p.priceMnt];
  return { min: Math.min(...prices), max: Math.max(...prices) };
}

/** null = stock not counted (always available). */
export function countedStock(p: CatalogProduct): number | null {
  if (p.variants.some((v) => v.stock === null)) return null;
  return p.variants.reduce((sum, v) => sum + (v.stock ?? 0), 0);
}

export function isSoldOut(p: CatalogProduct): boolean {
  const stock = countedStock(p);
  return stock !== null && stock <= 0;
}

export function isNew(p: CatalogProduct, now = new Date()): boolean {
  return now.getTime() - p.createdAt.getTime() <= NEW_DAYS * 86_400_000;
}

export function salePercent(p: CatalogProduct): number | null {
  if (!p.compareAtPriceMnt || p.compareAtPriceMnt <= p.priceMnt) return null;
  return Math.round((1 - p.priceMnt / p.compareAtPriceMnt) * 100);
}

export type Badge = { kind: "new" | "sale" | "low" | "out"; percent?: number };

/** At most two badges, most important first: Дууссан › −N% › Цөөн үлдсэн › Шинэ. */
export function badgesFor(p: CatalogProduct, now = new Date()): Badge[] {
  const out: Badge[] = [];
  if (isSoldOut(p)) out.push({ kind: "out" });
  const percent = salePercent(p);
  if (percent) out.push({ kind: "sale", percent });
  const stock = countedStock(p);
  if (!isSoldOut(p) && stock !== null && stock <= LOW_STOCK_MAX) out.push({ kind: "low" });
  if (isNew(p, now)) out.push({ kind: "new" });
  return out.slice(0, 2);
}

export type Swatch = { key: string; hex: string; name: string; soldOut: boolean };

export function swatches(p: CatalogProduct, locale: Locale): Swatch[] {
  const seen = new Map<string, Swatch>();
  for (const v of p.variants) {
    if (!v.colorKey || !v.colorHex) continue;
    const current = seen.get(v.colorKey);
    const available = v.stock === null || v.stock > 0;
    if (current) current.soldOut = current.soldOut && !available;
    else
      seen.set(v.colorKey, {
        key: v.colorKey,
        hex: v.colorHex,
        name: (locale === "en" ? v.colorEn : v.colorMn) ?? v.colorKey,
        soldOut: !available,
      });
  }
  return [...seen.values()];
}

/** Material groups for the filter, from the material text. */
export const MATERIALS = ["cashmere", "camel", "wool", "merino", "silk", "felt"] as const;
export type Material = (typeof MATERIALS)[number];

export function materialsOf(p: Pick<ProductRow, "materialEn">): Material[] {
  const text = p.materialEn.toLowerCase();
  const found: Material[] = [];
  if (text.includes("cashmere")) found.push("cashmere");
  if (text.includes("camel")) found.push("camel");
  if (/sheep wool|(?<!camel |merino )wool/.test(text)) found.push("wool");
  if (text.includes("merino")) found.push("merino");
  if (text.includes("silk")) found.push("silk");
  if (text.includes("felt")) found.push("felt");
  return found;
}

export function localized<T extends Record<string, unknown>>(row: T, field: string, locale: Locale): string {
  const key = `${field}${locale === "en" ? "En" : "Mn"}`;
  return String(row[key] ?? "");
}

// ───────────────────────── Cards ─────────────────────────

export type CardProduct = {
  id: number;
  sku: string;
  slug: string;
  name: string;
  priceMnt: number;
  fromPrice: boolean;
  compareAtPriceMnt: number | null;
  images: { path: string; alt: string }[];
  swatches: Swatch[];
  badges: Badge[];
  soldOut: boolean;
  rating: { average: number; count: number } | null;
};

export function toCard(p: CatalogProduct, locale: Locale, now = new Date()): CardProduct {
  const range = priceRange(p);
  return {
    id: p.id,
    sku: p.sku,
    slug: p.slug,
    name: locale === "en" ? p.nameEn : p.nameMn,
    priceMnt: range.min,
    fromPrice: range.min !== range.max,
    compareAtPriceMnt: p.compareAtPriceMnt,
    images: p.images.slice(0, 2).map((img) => ({ path: img.path, alt: locale === "en" ? img.altEn : img.altMn })),
    swatches: swatches(p, locale),
    badges: badgesFor(p, now),
    soldOut: isSoldOut(p),
    rating: p.rating,
  };
}

// ───────────────────────── Listings ─────────────────────────

export const SORTS = ["featured", "new", "price-asc", "price-desc"] as const;
export type Sort = (typeof SORTS)[number];

export const PRICE_BANDS = [
  { id: "0-100000", min: 0, max: 100_000 },
  { id: "100000-300000", min: 100_000, max: 300_000 },
  { id: "300000-600000", min: 300_000, max: 600_000 },
  { id: "600000-", min: 600_000, max: Number.POSITIVE_INFINITY },
] as const;

export type ListingQuery = {
  category?: string;
  tag?: string;
  sale?: boolean;
  isNew?: boolean;
  q?: string;
  sizes?: string[];
  colors?: string[];
  materials?: string[];
  prices?: string[];
  inStock?: boolean;
  onSale?: boolean;
  sort?: Sort;
  page?: number;
};

export type Facet = { value: string; label: string; count: number; hex?: string };

export type Listing = {
  items: CardProduct[];
  total: number;
  shown: number;
  page: number;
  pages: number;
  facets: { sizes: Facet[]; colors: Facet[]; materials: Material[]; prices: Facet[] };
};

function inCategory(p: CatalogProduct, slug: string): boolean {
  return p.categorySlug === slug || p.categorySlug.startsWith(`${slug}/`);
}

/** Size order for facets: letters, then ages, then numbers. */
const SIZE_ORDER = ["XS", "S", "M", "L", "XL", "XXL"];
function sizeRank(size: string): number {
  const letter = SIZE_ORDER.indexOf(size);
  if (letter >= 0) return letter;
  const n = Number.parseInt(size.replace(/[^\d]/g, ""), 10);
  return 100 + (Number.isNaN(n) ? 999 : n);
}

export async function listProducts(query: ListingQuery, locale: Locale, now = new Date()): Promise<Listing> {
  const snapshot = await getSnapshot();
  // 1. The scope: what this page is about (category, collection tag, sale, new, search).
  let scope = snapshot.products.filter((p) => isListed(p, snapshot));
  if (query.category) scope = scope.filter((p) => inCategory(p, query.category!));
  if (query.tag) scope = scope.filter((p) => p.tags.includes(query.tag!));
  if (query.sale) scope = scope.filter((p) => salePercent(p) !== null);
  if (query.isNew) scope = scope.filter((p) => isNew(p, now));
  const q = query.q?.trim();
  if (q) scope = scope.filter((p) => matchesQuery(p, q, snapshot));

  // 2. Facets come from the scope, so every option leads somewhere.
  const sizeCounts = new Map<string, number>();
  const colorCounts = new Map<string, { count: number; hex: string; label: string }>();
  for (const p of scope) {
    for (const size of new Set(p.variants.map((v) => v.size).filter((s): s is string => Boolean(s))))
      sizeCounts.set(size, (sizeCounts.get(size) ?? 0) + 1);
    for (const s of swatches(p, locale)) {
      const c = colorCounts.get(s.key);
      colorCounts.set(s.key, { count: (c?.count ?? 0) + 1, hex: s.hex, label: s.name });
    }
  }
  const materials = MATERIALS.filter((m) => scope.some((p) => materialsOf(p).includes(m)));

  // 3. The visitor's filters.
  let items = scope;
  if (query.sizes?.length) items = items.filter((p) => p.variants.some((v) => v.size && query.sizes!.includes(v.size)));
  if (query.colors?.length)
    items = items.filter((p) => p.variants.some((v) => v.colorKey && query.colors!.includes(v.colorKey)));
  if (query.materials?.length) items = items.filter((p) => materialsOf(p).some((m) => query.materials!.includes(m)));
  if (query.prices?.length) {
    const bands = PRICE_BANDS.filter((b) => query.prices!.includes(b.id));
    items = items.filter((p) => bands.some((b) => priceRange(p).min >= b.min && priceRange(p).min < b.max));
  }
  if (query.inStock) items = items.filter((p) => !isSoldOut(p));
  if (query.onSale) items = items.filter((p) => salePercent(p) !== null);

  // 4. Order.
  const sort: Sort = query.sort ?? (q ? "featured" : "featured");
  const byPrice = (p: CatalogProduct) => priceRange(p).min;
  items = [...items].sort((a, b) => {
    if (q && sort === "featured") return searchScore(b, q) - searchScore(a, q) || b.featured - a.featured;
    switch (sort) {
      case "new":
        return b.createdAt.getTime() - a.createdAt.getTime();
      case "price-asc":
        return byPrice(a) - byPrice(b) || a.id - b.id;
      case "price-desc":
        return byPrice(b) - byPrice(a) || a.id - b.id;
      default:
        // Sold-out products sink to the end of the default order.
        return (
          Number(isSoldOut(a)) - Number(isSoldOut(b)) ||
          b.featured - a.featured ||
          b.createdAt.getTime() - a.createdAt.getTime()
        );
    }
  });

  // 5. «Цааш үзэх»: page N shows the first N × 24, so the page stays crawlable.
  const pages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, query.page ?? 1), pages);
  const shown = Math.min(items.length, page * PAGE_SIZE);
  return {
    items: items.slice(0, shown).map((p) => toCard(p, locale, now)),
    total: items.length,
    shown,
    page,
    pages,
    facets: {
      sizes: [...sizeCounts.entries()]
        .sort(([a], [b]) => sizeRank(a) - sizeRank(b))
        .map(([value, count]) => ({ value, label: value, count })),
      colors: [...colorCounts.entries()].map(([value, c]) => ({ value, label: c.label, count: c.count, hex: c.hex })),
      materials,
      prices: PRICE_BANDS.map((b) => ({
        value: b.id,
        label: b.id,
        count: scope.filter((p) => priceRange(p).min >= b.min && priceRange(p).min < b.max).length,
      })).filter((f) => f.count > 0),
    },
  };
}

// ───────────────────────── Single products and categories ─────────────────────────

/** Active products only; hidden and draft products answer 404 (docs/04 §3). */
export async function productBySlug(slug: string): Promise<CatalogProduct | null> {
  const snapshot = await getSnapshot();
  const p = snapshot.bySlug.get(slug);
  return p && p.status === "active" ? p : null;
}

export async function relatedProducts(p: CatalogProduct, locale: Locale, count = 4): Promise<CardProduct[]> {
  const snapshot = await getSnapshot();
  const parent = p.categorySlug.split("/")[0]!;
  const pool = snapshot.products.filter((o) => o.id !== p.id && isListed(o, snapshot) && !isSoldOut(o));
  const same = pool.filter((o) => o.categorySlug === p.categorySlug);
  const near = pool.filter((o) => o.categorySlug !== p.categorySlug && inCategory(o, parent));
  return [...same, ...near]
    .sort((a, b) => b.featured - a.featured)
    .slice(0, count)
    .map((o) => toCard(o, locale));
}

export async function productsBySkus(skus: string[], locale: Locale): Promise<CardProduct[]> {
  const snapshot = await getSnapshot();
  return skus
    .map((sku) => snapshot.products.find((p) => p.sku === sku))
    .filter((p): p is CatalogProduct => Boolean(p && isListed(p, snapshot)))
    .map((p) => toCard(p, locale));
}

export async function categoryTrail(slug: string): Promise<CategoryRow[]> {
  const snapshot = await getSnapshot();
  const trail: CategoryRow[] = [];
  let current = snapshot.categoryBySlug.get(slug);
  while (current) {
    trail.unshift(current);
    current = current.parentSlug ? snapshot.categoryBySlug.get(current.parentSlug) : undefined;
  }
  return trail;
}

export async function visibleCategories(): Promise<CategoryRow[]> {
  const snapshot = await getSnapshot();
  return snapshot.categories.filter((c) => {
    if (c.hidden) return false;
    return snapshot.products.some((p) => isListed(p, snapshot) && inCategory(p, c.slug));
  });
}
