import { SORTS, type ListingQuery, type Sort } from "./data";

/*
 * Listing URLs: ?size=M&size=L&color=CAM&mat=cashmere&price=100000-300000&stock=1
 * &sale=1&sort=price-asc&page=2 (&q= on /search, &lang=en in English).
 */
export type Params = Record<string, string | string[] | undefined>;

const list = (v: string | string[] | undefined) =>
  (Array.isArray(v) ? v : v ? [v] : []).map((s) => s.slice(0, 40)).slice(0, 20);

export function parseListing(params: Params): ListingQuery {
  const sort =
    typeof params.sort === "string" && (SORTS as readonly string[]).includes(params.sort)
      ? (params.sort as Sort)
      : undefined;
  const page = Number.parseInt(typeof params.page === "string" ? params.page : "1", 10);
  return {
    sizes: list(params.size),
    colors: list(params.color),
    materials: list(params.mat),
    prices: list(params.price),
    inStock: params.stock === "1",
    onSale: params.sale === "1",
    sort,
    page: Number.isFinite(page) && page > 0 ? Math.min(page, 50) : 1,
    q: typeof params.q === "string" ? params.q.slice(0, 80) : undefined,
  };
}

/** Rebuild a query string from params with some keys changed (null removes). */
export function withParams(base: string, params: Params, changes: Record<string, string | string[] | null>): string {
  const out = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (key in changes) continue;
    for (const v of list(value)) out.append(key, v);
  }
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) continue;
    for (const v of Array.isArray(value) ? value : [value]) out.append(key, v);
  }
  const query = out.toString();
  return query ? `${base}?${query}` : base;
}

export function activeFilterCount(q: ListingQuery): number {
  return (
    (q.sizes?.length ?? 0) +
    (q.colors?.length ?? 0) +
    (q.materials?.length ?? 0) +
    (q.prices?.length ?? 0) +
    (q.inStock ? 1 : 0) +
    (q.onSale ? 1 : 0)
  );
}
