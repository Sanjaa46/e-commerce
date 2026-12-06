import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { expandVariants, type ColorTable, type ExpandedVariant } from "./catalog";
import {
  calendarFile,
  categoriesFile,
  collectionsFile,
  colorsFile,
  customersFile,
  deliveryAreasFile,
  ordersFile,
  productNotesFile,
  productsFile,
  promoCodesFile,
  REVIEW_POOLS,
  reviewsFile,
  servicesFile,
  sizeChartsFile,
  staffFile,
  storesFile,
  type ProductFixture,
} from "./schemas";

/*
 * Reads and validates every fixture in data/ (docs/04): each file against its zod
 * schema, then the references between files. Cached per process.
 */

export function dataDir(): string {
  return process.env.TAL_DATA_DIR ?? path.join(process.cwd(), "data");
}

function read<S extends z.ZodType>(file: string, schema: S): z.infer<S> {
  const full = path.join(dataDir(), file);
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(full, "utf8"));
  } catch (error) {
    throw new Error(`data/${file}: cannot read (${(error as Error).message})`);
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new Error(`data/${file} is invalid:\n${z.prettifyError(parsed.error)}`);
  return parsed.data;
}

function loadRaw() {
  return {
    colors: read("colors.json", colorsFile) as ColorTable,
    categories: read("categories.json", categoriesFile),
    notes: read("product-notes.json", productNotesFile),
    products: read("products.json", productsFile),
    reviews: read("reviews.json", reviewsFile),
    collections: read("collections.json", collectionsFile),
    stores: read("stores.json", storesFile),
    staff: read("staff.json", staffFile),
    services: read("services.json", servicesFile),
    delivery: read("delivery-areas.json", deliveryAreasFile),
    promoCodes: read("promo-codes.json", promoCodesFile),
    calendar: read("calendar.json", calendarFile),
    customers: read("customers.json", customersFile),
    orders: read("orders.json", ordersFile),
    sizeCharts: read("size-charts.json", sizeChartsFile),
  };
}

export type Fixtures = ReturnType<typeof loadRaw> & {
  /** Variants per product SKU, expanded deterministically. */
  variantsBySku: Map<string, ExpandedVariant[]>;
  /** Every orderable SKU (variant SKUs; the product SKU for a product without variants). */
  orderable: Map<string, { product: ProductFixture; variant: ExpandedVariant }>;
};

function unique<T>(items: T[], key: (item: T) => string, what: string, problems: string[]) {
  const seen = new Set<string>();
  for (const item of items) {
    const k = key(item);
    if (seen.has(k)) problems.push(`duplicate ${what}: ${k}`);
    seen.add(k);
  }
}

export function validateFixtures(f: ReturnType<typeof loadRaw>): Fixtures {
  const problems: string[] = [];
  const categories = new Set(f.categories.map((c) => c.slug));
  unique(f.categories, (c) => c.slug, "category", problems);
  for (const c of f.categories) {
    if (c.parent && !categories.has(c.parent)) problems.push(`category ${c.slug}: unknown parent ${c.parent}`);
    if (c.slug.includes("/") && c.parent !== c.slug.split("/")[0])
      problems.push(`category ${c.slug}: parent must be its path prefix`);
  }

  unique(f.products, (p) => p.sku, "product sku", problems);
  unique(f.products, (p) => p.slug, "product slug", problems);
  const variantsBySku = new Map<string, ExpandedVariant[]>();
  const orderable = new Map<string, { product: ProductFixture; variant: ExpandedVariant }>();
  for (const p of f.products) {
    if (!categories.has(p.category)) problems.push(`${p.sku}: unknown category ${p.category}`);
    if (p.compare_at_price_mnt !== undefined && p.compare_at_price_mnt <= p.price_mnt)
      problems.push(`${p.sku}: compare-at price must be above the price`);
    if (p.options.amounts && (p.options.sizes || p.options.colors)) problems.push(`${p.sku}: amounts stand alone`);
    if (p.options.amounts && p.options.amounts[0] !== p.price_mnt)
      problems.push(`${p.sku}: the product price is the smallest amount`);
    for (const n of p.missing_images ?? [])
      if (n > p.images) problems.push(`${p.sku}: missing image ${n} > ${p.images}`);
    const variants = expandVariants(p, f.colors);
    variantsBySku.set(p.sku, variants);
    const keys = new Set(variants.map((v) => v.key));
    for (const key of Object.keys(p.stock?.overrides ?? {}))
      if (!keys.has(key)) problems.push(`${p.sku}: stock override ${key} matches no variant`);
    for (const v of variants) {
      if (orderable.has(v.sku)) problems.push(`duplicate variant sku ${v.sku}`);
      orderable.set(v.sku, { product: p, variant: v });
    }
  }
  const productSkus = new Set(f.products.map((p) => p.sku));

  for (const pool of REVIEW_POOLS) if (!f.reviews.pools[pool]) problems.push(`reviews: missing pool ${pool}`);

  for (const c of f.collections) {
    if (!productSkus.has(c.cover)) problems.push(`collection ${c.slug}: unknown cover ${c.cover}`);
    if (!f.products.some((p) => p.status === "active" && p.tags.includes(c.tag)))
      problems.push(`collection ${c.slug}: no active product carries tag ${c.tag}`);
  }

  const serviceSlugs = new Set(f.services.map((s) => s.slug));
  const staffSlugs = new Set(f.staff.map((s) => s.slug));
  const storeSlugs = new Set(f.stores.map((s) => s.slug));
  for (const s of f.stores)
    for (const svc of s.services) if (!serviceSlugs.has(svc)) problems.push(`store ${s.slug}: unknown service ${svc}`);
  for (const s of f.services) {
    for (const st of s.staff) if (!staffSlugs.has(st)) problems.push(`service ${s.slug}: unknown staff ${st}`);
    for (const st of s.stores) if (!storeSlugs.has(st)) problems.push(`service ${s.slug}: unknown store ${st}`);
  }

  const areaIds = new Set(f.delivery.areas.map((a) => a.id));
  unique(f.delivery.areas, (a) => a.id, "delivery area", problems);
  for (const a of f.delivery.areas) {
    if (a.type === "pickup" && (!a.store || !storeSlugs.has(a.store)))
      problems.push(`area ${a.id}: pickup needs a store`);
    if (a.cod && a.type !== "district") problems.push(`area ${a.id}: cash on delivery is for UB districts only`);
  }

  const promoCodes = new Set(f.promoCodes.map((p) => p.code));
  unique(f.promoCodes, (p) => p.code, "promo code", problems);

  const personas = new Map(f.customers.customers.map((c) => [c.persona, c]));
  unique(f.customers.customers, (c) => c.id, "customer id", problems);
  unique(
    f.customers.customers.filter((c) => c.phone),
    (c) => c.phone!,
    "customer phone",
    problems,
  );
  unique(
    f.customers.customers.filter((c) => c.email),
    (c) => c.email!,
    "customer e-mail",
    problems,
  );
  for (const c of f.customers.customers) {
    if (!c.phone && !c.email) problems.push(`customer ${c.persona}: needs a phone or an e-mail`);
    for (const a of c.addresses)
      if (!areaIds.has(a.area)) problems.push(`customer ${c.persona}: unknown area ${a.area}`);
    if (c.addresses.length > 0 && c.addresses.filter((a) => a.default).length !== 1)
      problems.push(`customer ${c.persona}: exactly one default address`);
    for (const sku of c.wishlist)
      if (!productSkus.has(sku)) problems.push(`customer ${c.persona}: unknown wishlist ${sku}`);
  }

  unique(f.orders.orders, (o) => o.number, "order number", problems);
  for (const o of f.orders.orders) {
    const who = o.customer ? personas.get(o.customer) : undefined;
    if (o.customer && !who) problems.push(`${o.number}: unknown persona ${o.customer}`);
    if (!areaIds.has(o.area)) problems.push(`${o.number}: unknown area ${o.area}`);
    if (o.promo && !promoCodes.has(o.promo)) problems.push(`${o.number}: unknown promo ${o.promo}`);
    if (!o.customer && !o.address && !o.area.startsWith("pickup"))
      problems.push(`${o.number}: a guest delivery needs an address`);
    if (who && !o.address) {
      const address =
        o.address_index !== undefined ? who.addresses[o.address_index] : who.addresses.find((a) => a.default);
      if (!address) problems.push(`${o.number}: ${o.customer} has no such address`);
      else if (address.area !== o.area) problems.push(`${o.number}: address area ${address.area} ≠ ${o.area}`);
    }
    if (o.payment === "cod") {
      const area = f.delivery.areas.find((a) => a.id === o.area);
      if (area && !area.cod) problems.push(`${o.number}: cash on delivery is not offered in ${o.area}`);
    }
    for (const line of o.lines) if (!orderable.has(line.sku)) problems.push(`${o.number}: unknown sku ${line.sku}`);
  }

  if (problems.length > 0) throw new Error(`Fixture problems in data/:\n- ${problems.join("\n- ")}`);
  return { ...f, variantsBySku, orderable };
}

const globalForFixtures = globalThis as unknown as { __talFixtures?: { dir: string; fixtures: Fixtures } };

export function loadFixtures(options: { fresh?: boolean } = {}): Fixtures {
  const dir = dataDir();
  const cached = globalForFixtures.__talFixtures;
  if (!options.fresh && cached && cached.dir === dir) return cached.fixtures;
  const fixtures = validateFixtures(loadRaw());
  globalForFixtures.__talFixtures = { dir, fixtures };
  return fixtures;
}
