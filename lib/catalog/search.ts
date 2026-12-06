/*
 * Search across scripts (docs/04 §3: the Latin-only «Cashmere Travel Wrap"; people
 * type Mongolian in Latin letters too). Text and query are reduced to a phonetic
 * skeleton: Cyrillic is transliterated, and o/u/ө/ү — which Mongolian Latin spelling
 * mixes freely — collapse to one letter. "ноолууран", "noolooran" and "nooluuran"
 * all become "noolooran".
 */

const CYRILLIC: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "yo",
  ж: "j",
  з: "z",
  и: "i",
  й: "i",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  ө: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "o",
  ү: "o",
  ф: "f",
  х: "kh",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "sh",
  ъ: "",
  ы: "i",
  ь: "i",
  э: "e",
  ю: "yo",
  я: "ya",
};

export function skeleton(text: string): string {
  let out = "";
  for (const ch of text.normalize("NFKC").toLowerCase()) out += CYRILLIC[ch] ?? ch;
  return out
    .replace(/u/g, "o")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

type Searchable = {
  sku: string;
  slug: string;
  nameMn: string;
  nameEn: string;
  materialMn: string;
  materialEn: string;
  descriptionMn: string;
  descriptionEn: string;
  categorySlug: string;
  tags: string[];
};

type CategoryLookup = { categoryBySlug: Map<string, { nameMn: string; nameEn: string; parentSlug: string | null }> };

const fieldCache = new WeakMap<object, { name: string; category: string; material: string; body: string }>();

function fields(p: Searchable, snapshot?: CategoryLookup) {
  const cached = fieldCache.get(p);
  if (cached) return cached;
  const category = snapshot?.categoryBySlug.get(p.categorySlug);
  const parent = category?.parentSlug ? snapshot?.categoryBySlug.get(category.parentSlug) : undefined;
  const value = {
    name: skeleton(`${p.nameMn} ${p.nameEn} ${p.sku} ${p.slug}`),
    category: skeleton(
      `${category?.nameMn ?? ""} ${category?.nameEn ?? ""} ${parent?.nameMn ?? ""} ${parent?.nameEn ?? ""} ${p.tags.join(" ")}`,
    ),
    material: skeleton(`${p.materialMn} ${p.materialEn}`),
    body: skeleton(`${p.descriptionMn} ${p.descriptionEn}`),
  };
  fieldCache.set(p, value);
  return value;
}

function tokens(query: string): string[] {
  return skeleton(query)
    .split(" ")
    .filter((t) => t.length >= 2);
}

/** Every word of the query must appear somewhere (prefix match). */
export function matchesQuery(p: Searchable, query: string, snapshot?: CategoryLookup): boolean {
  const words = tokens(query);
  if (words.length === 0) return false;
  const f = fields(p, snapshot);
  const all = ` ${f.name} ${f.category} ${f.material} ${f.body} `;
  return words.every((w) => all.includes(` ${w}`) || (w.length >= 4 && all.includes(w)));
}

export function searchScore(p: Searchable, query: string): number {
  const f = fieldCache.get(p);
  if (!f) return 0;
  return tokens(query).reduce((score, w) => {
    if (f.name.includes(w)) score += 5;
    if (f.category.includes(w)) score += 3;
    if (f.material.includes(w)) score += 2;
    if (f.body.includes(w)) score += 1;
    return score;
  }, 0);
}
