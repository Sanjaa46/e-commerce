import { feedCatalog } from "@/lib/feeds/catalog";
import { stockFeed } from "@/lib/feeds/formats";
import { jsonResponse } from "@/lib/feeds/respond";
import { logged } from "@/lib/lab/inbound";

/** GET /feeds/stock.json — `[{ sku, stock }]` only, for partial updates. */
export async function GET(request: Request) {
  return logged("feed", request, async () => jsonResponse(stockFeed(await feedCatalog())));
}
