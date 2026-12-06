import type { Locale } from "@/lib/i18n/config";

/** Kids' sizes are stored in Mongolian ("4–5 нас"); English shows "4–5 years". */
export function sizeLabel(size: string, locale: Locale): string {
  if (locale === "en") {
    const age = /^(\d+)–(\d+) нас$/.exec(size);
    if (age) return `${age[1]}–${age[2]} years`;
  }
  return size;
}

export type VariantOptions = {
  size: string | null;
  colorMn: string | null;
  colorEn: string | null;
  amountLabel: string | null;
};

/** "Тэмээн · M" / "Camel · M" — the order of docs/03 §4's example. */
export function variantLabel(v: VariantOptions, locale: Locale): string | null {
  const parts = [locale === "en" ? v.colorEn : v.colorMn, v.size ? sizeLabel(v.size, locale) : null, v.amountLabel];
  const label = parts.filter(Boolean).join(" · ");
  return label || null;
}
