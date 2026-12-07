import { feedCatalog } from "@/lib/feeds/catalog";
import { TEMPLATE_COLUMNS, templateRows } from "@/lib/feeds/formats";
import { feedResponse } from "@/lib/feeds/respond";
import { templateXlsx } from "@/lib/feeds/xlsx";
import { logged } from "@/lib/lab/inbound";

/** GET /feeds/products.xlsx — Voicollo's template columns as an Excel file. */
export async function GET(request: Request) {
  return logged("feed", request, async () =>
    feedResponse(
      new Uint8Array(await templateXlsx(TEMPLATE_COLUMNS, templateRows(await feedCatalog()))),
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ),
  );
}
