import "server-only";
import { feedCatalog } from "@/lib/feeds/catalog";
import { TEMPLATE_COLUMNS, templateRows, toCsv, type TemplateCell } from "@/lib/feeds/formats";
import { templateXlsx } from "@/lib/feeds/xlsx";

/*
 * /admin/export (docs/03 §2.1, §2.5): the catalog in Voicollo's template columns as
 * Excel and CSV, a stock-only file, a file with four deliberate mistakes for the
 * import preview, and the CSV to put in a public Google Sheet.
 */

export const EXPORT_FILES = [
  "tal-catalog.xlsx",
  "tal-catalog.csv",
  "tal-stock-only.xlsx",
  "tal-with-errors.xlsx",
  "tal-google-sheet.csv",
] as const;
export type ExportFile = (typeof EXPORT_FILES)[number];

const col = (name: (typeof TEMPLATE_COLUMNS)[number]) => TEMPLATE_COLUMNS.indexOf(name);

/** The four mistakes of tal-with-errors.xlsx, each on a named row so testers know where to look. */
export const DELIBERATE_MISTAKES = [
  { sku: "TAL-W-SW-001-CAM-S", key: "missing_price" },
  { sku: "TAL-W-SW-002-CAM-S", key: "foreign_code" },
  { sku: "TAL-W-SW-003-CAM-S", key: "private_picture" },
  { sku: "TAL-W-SW-004-WHT-S", key: "deep_category" },
] as const;

export function withMistakes(rows: TemplateCell[][]): TemplateCell[][] {
  const out = rows.map((r) => [...r]);
  const find = (sku: string) => out.find((r) => r[col("Код")] === sku);
  const missingPrice = find(DELIBERATE_MISTAKES[0].sku);
  if (missingPrice) missingPrice[col("Үнэ")] = null;
  // «Код» of another product's variant, under this product's «Бүтээгдэхүүний код».
  const foreign = find(DELIBERATE_MISTAKES[1].sku);
  if (foreign) foreign[col("Код")] = "TAL-W-SW-003-CAM-M";
  const privatePicture = find(DELIBERATE_MISTAKES[2].sku);
  if (privatePicture) privatePicture[col("Зураг")] = "http://192.168.1.20/media/products/TAL-W-SW-003-1.jpg";
  const deep = find(DELIBERATE_MISTAKES[3].sku);
  if (deep) deep[col("Ангилал")] = "Эмэгтэй > Цамц > Ноолуур > Өвөл > Шинэ > Хямдрал";
  return out;
}

export async function exportFile(name: ExportFile): Promise<{ body: Uint8Array<ArrayBuffer>; type: string }> {
  const rows = templateRows(await feedCatalog());
  const xlsx = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const csv = "text/csv; charset=utf-8";
  switch (name) {
    case "tal-catalog.xlsx":
      return { body: new Uint8Array(await templateXlsx(TEMPLATE_COLUMNS, rows)), type: xlsx };
    case "tal-catalog.csv":
    case "tal-google-sheet.csv":
      return { body: new TextEncoder().encode(toCsv(TEMPLATE_COLUMNS, rows)), type: csv };
    case "tal-stock-only.xlsx": {
      const stock = rows.filter((r) => r[col("Үлдэгдэл")] !== null).map((r) => [r[col("Код")]!, r[col("Үлдэгдэл")]!]);
      return { body: new Uint8Array(await templateXlsx(["Код", "Үлдэгдэл"], stock, "Үлдэгдэл")), type: xlsx };
    }
    case "tal-with-errors.xlsx":
      return { body: new Uint8Array(await templateXlsx(TEMPLATE_COLUMNS, withMistakes(rows))), type: xlsx };
  }
}
