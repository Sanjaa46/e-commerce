import { feedCatalog } from "@/lib/feeds/catalog";
import { merchantXml } from "@/lib/feeds/formats";
import { feedResponse } from "@/lib/feeds/respond";
import { logged } from "@/lib/lab/inbound";
import { siteUrl } from "@/lib/site";

/** GET /feeds/merchant.xml — RSS 2.0 with g: fields (Google Merchant / Facebook catalog). */
export async function GET(request: Request) {
  return logged("feed", request, async () =>
    feedResponse(
      merchantXml(await feedCatalog(), {
        url: siteUrl(),
        title: "ТАЛ",
        description: "ТАЛ — монгол ноолуур ба эсгий (туршилтын дэлгүүр)",
      }),
      "application/rss+xml; charset=utf-8",
    ),
  );
}
