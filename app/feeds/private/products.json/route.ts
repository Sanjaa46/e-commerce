import { feedCatalog } from "@/lib/feeds/catalog";
import { jsonFeed } from "@/lib/feeds/formats";
import { jsonResponse } from "@/lib/feeds/respond";
import { logged } from "@/lib/lab/inbound";
import { secretMatches, siteSecret } from "@/lib/lab/site-secrets";

/**
 * GET /feeds/private/products.json — the JSON feed behind a header, as Voicollo's
 * source login headers send it: `X-Feed-Token: <FEED_TOKEN>` (docs/03 §2.2).
 */
export async function GET(request: Request) {
  return logged("feed", request, async (meta) => {
    const given = request.headers.get("x-feed-token");
    const expected = (await siteSecret("feedToken")).value;
    meta.auth = !expected ? "unconfigured" : !given ? "missing" : secretMatches(given, expected) ? "ok" : "wrong";
    if (meta.auth !== "ok") {
      return jsonResponse({ error: "X-Feed-Token толгой дутуу эсвэл буруу байна." }, 401);
    }
    return jsonResponse(jsonFeed(await feedCatalog()));
  });
}
