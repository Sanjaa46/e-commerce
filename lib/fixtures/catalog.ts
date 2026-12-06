import { formatMnt } from "@/lib/i18n/format";
import { intBetween, seededRandom } from "@/lib/random";
import type { ColorKey, ProductFixture, ReviewPool } from "./schemas";

/*
 * Turns the compact product fixtures into variants, stock, images and review picks.
 * Pure and deterministic: the seed, the tests and the media generator share it.
 */

export type ColorTable = Record<ColorKey, { mn: string; en: string; hex: string }>;

export type ExpandedVariant = {
  sku: string;
  /** Override key: `<COLOR>-<SIZECODE>`, `<COLOR>` or `<SIZECODE>`; "" for a product without variants. */
  key: string;
  size: string | null;
  colorKey: ColorKey | null;
  colorMn: string | null;
  colorEn: string | null;
  colorHex: string | null;
  amountLabel: string | null;
  /** null = the product's price */
  priceMnt: number | null;
  /** null = not counted */
  stock: number | null;
  sort: number;
};

/** "2–3 нас" → 2-3Y, "150×200" → 150X200, "Ø120" → D120, "36–38" → 36-38, 50000 → 50K. */
export function sizeCode(size: string): string {
  const age = /^(\d+)–(\d+) нас$/.exec(size);
  if (age) return `${age[1]}-${age[2]}Y`;
  return size.replace(/×/g, "X").replace(/^Ø/, "D").replace(/–/g, "-").toUpperCase();
}

export function amountCode(amount: number): string {
  return amount % 1000 === 0 ? `${amount / 1000}K` : String(amount);
}

export function optionAxes(p: ProductFixture): ("size" | "color" | "amount")[] {
  const axes: ("size" | "color" | "amount")[] = [];
  if (p.options.colors) axes.push("color");
  if (p.options.sizes) axes.push("size");
  if (p.options.amounts) axes.push("amount");
  return axes;
}

/** Stock ranges by category. Generated stock is 0 or ≥ 4, so the low-stock cases are only the pinned ones. */
function stockRange(category: string): [number, number] {
  if (category.endsWith("/palto")) return [4, 9];
  if (category.startsWith("emegtei") || category.startsWith("eregtei")) return [4, 18];
  if (category.startsWith("khuukhed")) return [5, 16];
  if (category.startsWith("ger-akhui")) return [4, 12];
  if (category.startsWith("dagaldakh")) return [6, 30];
  if (category.startsWith("esgii")) return [5, 20];
  return [4, 12];
}

export function expandVariants(p: ProductFixture, colors: ColorTable): ExpandedVariant[] {
  const untracked = p.stock?.untracked === true;
  const [lo, hi] = stockRange(p.category);
  const overrides = p.stock?.overrides ?? {};

  const stockFor = (sku: string, key: string): number | null => {
    if (untracked) return null;
    if (key in overrides) return overrides[key]!;
    if (p.stock?.all !== undefined) return p.stock.all;
    return intBetween(seededRandom(`stock:${sku}`), lo, hi);
  };

  if (p.options.amounts) {
    return p.options.amounts.map((amount, i) => {
      const code = amountCode(amount);
      const sku = `${p.sku}-${code}`;
      return {
        sku,
        key: code,
        size: null,
        colorKey: null,
        colorMn: null,
        colorEn: null,
        colorHex: null,
        amountLabel: formatMnt(amount),
        priceMnt: amount,
        stock: stockFor(sku, code),
        sort: i,
      };
    });
  }

  const colorList: (ColorKey | null)[] = p.options.colors ?? [null];
  const sizeList: (string | null)[] = p.options.sizes ?? [null];
  const out: ExpandedVariant[] = [];
  for (const color of colorList) {
    for (const size of sizeList) {
      const key = [color, size === null ? null : sizeCode(size)].filter(Boolean).join("-");
      const sku = key ? `${p.sku}-${key}` : p.sku;
      out.push({
        sku,
        key,
        size,
        colorKey: color,
        colorMn: color ? colors[color].mn : null,
        colorEn: color ? colors[color].en : null,
        colorHex: color ? colors[color].hex : null,
        amountLabel: null,
        priceMnt: null,
        stock: stockFor(sku, key),
        sort: out.length,
      });
    }
  }
  return out;
}

export const STORE_STOCK_MAX: Record<string, number> = { "tuv-delguur": 4, zaisan: 3, darkhan: 2 };

/** Per-store quantities for the store-stock tool; none for gift cards and the test product. */
export function storeStockFor(p: ProductFixture, variant: ExpandedVariant, storeSlug: string): number | null {
  if (p.category === "belgiin-kart" || p.category.startsWith("turshilt")) return null;
  if (p.stock?.all === 0) return 0;
  const max = STORE_STOCK_MAX[storeSlug] ?? 2;
  return intBetween(seededRandom(`store:${variant.sku}:${storeSlug}`), 0, max);
}

export type ImageKind = "front" | "detail" | "body" | "folded" | "swatch";
const IMAGE_KINDS: ImageKind[] = ["front", "detail", "body", "folded", "swatch"];

const KIND_ALT: Record<"wear" | "home" | "gift", Record<ImageKind, { mn: string; en: string }>> = {
  wear: {
    front: { mn: "урдаас", en: "front view" },
    detail: { mn: "сүлжмэлийн бүтэц, ойроос", en: "close-up of the texture" },
    body: { mn: "өмссөн байдал", en: "as worn" },
    folded: { mn: "эвхсэн байдал", en: "folded" },
    swatch: { mn: "өнгөний дээж", en: "colour swatches" },
  },
  home: {
    front: { mn: "бүтнээр нь", en: "full view" },
    detail: { mn: "хийц, ойроос", en: "close-up of the craft" },
    body: { mn: "гэрийн орчинд", en: "in a room" },
    folded: { mn: "эвхсэн байдал", en: "folded" },
    swatch: { mn: "өнгөний дээж", en: "colour swatches" },
  },
  gift: {
    front: { mn: "карт", en: "the card" },
    detail: { mn: "эсгий дугтуй", en: "the felt envelope" },
    body: { mn: "бэлгийн боодол", en: "gift wrapped" },
    folded: { mn: "цахим карт", en: "the e-mail card" },
    swatch: { mn: "дүнгүүд", en: "amounts" },
  },
};

export type ExpandedImage = {
  n: number;
  path: string;
  kind: ImageKind;
  alt: { mn: string; en: string };
  missing: boolean;
};

export function productImagePath(sku: string, n: number): string {
  return `/media/products/${sku}-${n}.jpg`;
}

export function expandImages(p: ProductFixture): ExpandedImage[] {
  const group = p.category.startsWith("ger-akhui") ? "home" : p.category === "belgiin-kart" ? "gift" : "wear";
  const missing = new Set(p.missing_images ?? []);
  return Array.from({ length: p.images }, (_, i) => {
    const kind = IMAGE_KINDS[i]!;
    const label = KIND_ALT[group][kind];
    return {
      n: i + 1,
      path: productImagePath(p.sku, i + 1),
      kind,
      alt: { mn: `${p.name.mn} — ${label.mn}`, en: `${p.name.en} — ${label.en}` },
      missing: missing.has(i + 1),
    };
  });
}

export function reviewPoolFor(category: string): ReviewPool {
  if (category.startsWith("turshilt")) return "test";
  if (category === "belgiin-kart") return "gift";
  if (category.endsWith("/palto")) return "coat";
  if (category.startsWith("khuukhed")) return "kids";
  if (category.startsWith("ger-akhui")) return "home";
  if (category === "dagaldakh/oims" || category.startsWith("esgii")) return "feet";
  if (category.startsWith("dagaldakh")) return "accessory";
  return "knit";
}

/** Which pool entries a product shows, and how many (2–6). */
export function reviewPicks(p: ProductFixture, poolSize: number): number[] {
  const random = seededRandom(`reviews:${p.sku}`);
  const count = Math.min(p.reviews ?? intBetween(random, 2, 6), poolSize);
  const start = intBetween(random, 0, poolSize - 1);
  // A step coprime with the pool size visits distinct entries.
  let step = intBetween(random, 1, Math.max(1, poolSize - 1));
  while (gcd(step, poolSize) !== 1) step++;
  return Array.from({ length: count }, (_, i) => (start + i * step) % poolSize);
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

export function specsFor(p: ProductFixture): { name: { mn: string; en: string }; value: { mn: string; en: string } }[] {
  const specs = [{ name: { mn: "Материал", en: "Material" }, value: p.material }];
  if (p.gauge)
    specs.push({ name: { mn: "Гейж", en: "Gauge" }, value: { mn: `${p.gauge} гейж`, en: `${p.gauge}-gauge` } });
  if (p.weight_g) {
    const kg = p.weight_g >= 1000;
    const v = kg ? (p.weight_g / 1000).toLocaleString("en-US", { maximumFractionDigits: 2 }) : String(p.weight_g);
    specs.push({
      name: { mn: "Жин", en: "Weight" },
      value: { mn: `${v} ${kg ? "кг" : "г"}`, en: `${v} ${kg ? "kg" : "g"}` },
    });
  }
  specs.push(...(p.extra_specs ?? []));
  specs.push({ name: { mn: "Гарал үүсэл", en: "Origin" }, value: p.origin });
  return specs;
}
