import { feedCatalog } from "@/lib/feeds/catalog";
import { productsAtom } from "@/lib/feeds/formats";
import { feedResponse } from "@/lib/feeds/respond";
import { logged } from "@/lib/lab/inbound";
import { absoluteUrl, siteUrl } from "@/lib/site";

/** GET /feeds/products.atom — Atom with g: fields. */
export async function GET(request: Request) {
  return logged("feed", request, async () => {
    const catalog = await feedCatalog();
    const updated = new Date(Math.max(0, ...catalog.map((p) => p.updatedAt.getTime())));
    return feedResponse(
      productsAtom(catalog, { url: siteUrl(), self: absoluteUrl("/feeds/products.atom"), title: "ТАЛ", updated }),
      "application/atom+xml; charset=utf-8",
    );
  });
}
