import type { Fixtures } from "@/lib/fixtures/load";
import { formatPhone } from "@/lib/i18n/format";
import { hoursText } from "@/lib/stores/hours";
import { careGuideDocx } from "./care-guide";
import { faqMarkdown, type FaqItem } from "./faq";
import { brandMarkSvg, careSymbolsSvg, sizeChartSvg, storeMapSvg, type SizeChart } from "./pictures";
import { priceListPdf, type PriceSection } from "./price-list";
import { loadFace } from "./svg-text";

/*
 * Everything scripts/knowledge/generate.ts writes, assembled from the fixtures without
 * touching the disk, so the unit tests check the same files the build ships.
 */

export type KnowledgeFile =
  { path: string; kind: "bytes"; bytes: Uint8Array } | { path: string; kind: "svg"; svg: string };

export type KnowledgeInput = {
  fixtures: Fixtures;
  faq: FaqItem[];
  careMarkdown: { mn: string; en: string };
  fonts: { regular: Uint8Array; semibold: Uint8Array; tugrik: Uint8Array; tugrikSemibold: Uint8Array };
};

export const KNOWLEDGE_PATHS = {
  priceList: "docs/tal-une-2026.pdf",
  careGuide: "docs/tal-archilgaa.docx",
  faq: "docs/tal-faq.md",
  sizeWomen: "knowledge/size-chart-women.png",
  sizeMen: "knowledge/size-chart-men.png",
  careSymbols: "knowledge/care-symbols.png",
  storeMap: "knowledge/store-map.png",
  brandMark: "brand/tal-mark.png",
} as const;

/** The listed catalog by top category, as the feeds list it: active products outside hidden categories. */
export function priceSections(f: Fixtures): PriceSection[] {
  const hidden = new Set(f.categories.filter((c) => c.hidden).map((c) => c.slug));
  const inHidden = (slug: string) => hidden.has(slug) || hidden.has(slug.split("/")[0]!);
  return f.categories
    .filter((c) => !c.parent && !hidden.has(c.slug))
    .sort((a, b) => a.sort - b.sort)
    .map((c) => ({
      title: c.name.mn,
      rows: f.products
        .filter((p) => p.status === "active" && !inHidden(p.category))
        .filter((p) => p.category === c.slug || p.category.startsWith(`${c.slug}/`))
        .map((p) => {
          const variants = f.variantsBySku.get(p.sku) ?? [];
          const sizes = [
            ...new Set(variants.map((v) => v.size ?? v.amountLabel).filter((s): s is string => Boolean(s))),
          ];
          return {
            sku: p.sku,
            name: p.name.mn,
            sizes: sizes.length === 0 ? null : sizes.length > 4 ? `${sizes[0]}–${sizes.at(-1)}` : sizes.join(", "),
            priceMnt: p.price_mnt,
            compareAtMnt: p.compare_at_price_mnt ?? null,
          };
        }),
    }))
    .filter((s) => s.rows.length > 0);
}

export async function buildKnowledge(input: KnowledgeInput): Promise<KnowledgeFile[]> {
  const f = input.fixtures;
  const faces = {
    regular: loadFace(input.fonts.regular, input.fonts.tugrik),
    bold: loadFace(input.fonts.semibold, input.fonts.tugrikSemibold),
  };
  const store = (slug: string) => {
    const s = f.stores.find((x) => x.slug === slug);
    if (!s) throw new Error(`store ${slug} missing from the fixtures`);
    return {
      name: s.name.mn,
      address: s.address.mn,
      phone: `Утас ${formatPhone(s.phone)}`,
      hours: hoursText(s.hours, "mn"),
    };
  };
  const flagship = f.stores.find((s) => s.slug === "tuv-delguur") ?? f.stores[0]!;
  const charts = f.sizeCharts as unknown as Record<string, SizeChart> & { how_to_measure: { mn: string } };
  const care = input.faq.filter((q) => q.topic === "archilgaa");
  const enc = new TextEncoder();
  return [
    {
      path: KNOWLEDGE_PATHS.priceList,
      kind: "bytes",
      bytes: await priceListPdf({
        sections: priceSections(f),
        phone: formatPhone(flagship.phone),
        stores: f.stores.map((s) => s.name.mn),
        fonts: input.fonts,
      }),
    },
    {
      path: KNOWLEDGE_PATHS.careGuide,
      kind: "bytes",
      bytes: await careGuideDocx({
        mn: { markdown: input.careMarkdown.mn, faq: care.map((q) => ({ q: q.q.mn, a: q.a.mn })) },
        en: { markdown: input.careMarkdown.en, faq: care.map((q) => ({ q: q.q.en, a: q.a.en })) },
      }),
    },
    {
      path: KNOWLEDGE_PATHS.faq,
      kind: "bytes",
      bytes: enc.encode(faqMarkdown(input.faq, formatPhone(flagship.phone))),
    },
    { path: KNOWLEDGE_PATHS.sizeWomen, kind: "svg", svg: sizeChartSvg(charts.women!, faces, charts.how_to_measure.mn) },
    { path: KNOWLEDGE_PATHS.sizeMen, kind: "svg", svg: sizeChartSvg(charts.men!, faces, charts.how_to_measure.mn) },
    { path: KNOWLEDGE_PATHS.careSymbols, kind: "svg", svg: careSymbolsSvg(faces) },
    {
      path: KNOWLEDGE_PATHS.storeMap,
      kind: "svg",
      svg: storeMapSvg({ tuv: store("tuv-delguur"), zaisan: store("zaisan"), darkhan: store("darkhan") }, faces),
    },
    { path: KNOWLEDGE_PATHS.brandMark, kind: "svg", svg: brandMarkSvg(faces) },
  ];
}
