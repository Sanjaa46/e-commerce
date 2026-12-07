import { feedCatalog } from "@/lib/feeds/catalog";
import { jsonFeed } from "@/lib/feeds/formats";
import { brokenFeed, feedBreak, jsonResponse } from "@/lib/feeds/respond";
import { logged } from "@/lib/lab/inbound";

/** GET /feeds/products.json — the full catalog with variants (docs/03 §2.2); /lab can break it on purpose. */
export async function GET(request: Request) {
  return logged("feed", request, async (meta) => {
    const mode = await feedBreak();
    if (mode) {
      meta.note = `broken on purpose: ${mode}`;
      return brokenFeed(mode, request);
    }
    return jsonResponse(jsonFeed(await feedCatalog()));
  });
}
