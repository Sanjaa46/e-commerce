import { feedCatalog } from "@/lib/feeds/catalog";
import { TEMPLATE_COLUMNS, templateRows, toCsv } from "@/lib/feeds/formats";
import { feedResponse } from "@/lib/feeds/respond";
import { logged } from "@/lib/lab/inbound";

/** GET /feeds/products.csv — Voicollo's template columns, UTF-8, one row per variant. */
export async function GET(request: Request) {
  return logged("feed", request, async () =>
    feedResponse(toCsv(TEMPLATE_COLUMNS, templateRows(await feedCatalog())), "text/csv; charset=utf-8"),
  );
}
