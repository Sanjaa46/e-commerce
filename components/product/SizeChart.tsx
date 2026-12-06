import { getTranslations } from "next-intl/server";
import { sizeLabel } from "@/lib/catalog/labels";
import { loadFixtures } from "@/lib/fixtures/load";
import type { Locale } from "@/lib/i18n/config";

const COLUMNS: Record<string, { mn: string; en: string }> = {
  bust_cm: { mn: "Цээж, см", en: "Bust, cm" },
  chest_cm: { mn: "Цээж, см", en: "Chest, cm" },
  waist_cm: { mn: "Бэлхүүс, см", en: "Waist, cm" },
  hips_cm: { mn: "Ташаа, см", en: "Hips, cm" },
  height_cm: { mn: "Өндөр, см", en: "Height, cm" },
  weight_kg: { mn: "Жин, кг", en: "Weight, kg" },
  shoe_eu: { mn: "Гутал (EU)", en: "Shoe (EU)" },
  foot_cm: { mn: "Хөлийн урт, см", en: "Foot length, cm" },
};

type Chart = "women" | "men" | "kids" | "socks" | "slippers";

/** The size chart from data/size-charts.json — the same numbers the size-advice tool uses. */
export async function SizeChart({ chart, locale }: { chart: Chart; locale: Locale }) {
  const t = await getTranslations("product");
  const charts = loadFixtures().sizeCharts;
  const data = charts[chart] as {
    title: { mn: string; en: string };
    columns: string[];
    rows: Record<string, unknown>[];
  };
  const cell = (value: unknown) => (Array.isArray(value) ? `${value[0]}–${value[1]}` : String(value ?? ""));
  return (
    <div className="size-chart">
      <div className="table-scroll" tabIndex={0} role="region" aria-label={data.title[locale]}>
        <table>
          <caption className="size-chart-caption">{data.title[locale]}</caption>
          <thead>
            <tr>
              <th scope="col">{t("size")}</th>
              {data.columns.map((c) => (
                <th key={c} scope="col">
                  {COLUMNS[c]?.[locale] ?? c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={String(row.size)}>
                <th scope="row">
                  {locale === "en" && row.size_en ? String(row.size_en) : sizeLabel(String(row.size), locale)}
                </th>
                {data.columns.map((c) => (
                  <td key={c}>{cell(row[c])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="t-small">{charts.how_to_measure[locale]}</p>
    </div>
  );
}
