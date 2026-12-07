import { feedCatalog } from "@/lib/feeds/catalog";
import { isSimple } from "@/lib/feeds/model";
import { logged } from "@/lib/lab/inbound";
import { absoluteUrl } from "@/lib/site";
import { wooAuth, wooAuthError, wooError } from "@/lib/woo/auth";
import { invalidParams, pagingHeaders, parseList } from "@/lib/woo/query";
import { wooVariation } from "@/lib/woo/serialize";

/** GET /wp-json/wc/v3/products/{id}/variations — a variable product's variations (`per_page=100&page=N`). */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return logged("woo", request, async (meta) => {
    const auth = await wooAuth(request);
    meta.auth = auth;
    if (auth !== "ok") return wooAuthError(auth);
    const id = Number((await params).id);
    const product = (await feedCatalog()).find((p) => p.id === id);
    if (!product) return wooError(404, "woocommerce_rest_product_invalid_id", "Invalid ID.");
    const url = new URL(new URL(request.url).pathname + new URL(request.url).search, absoluteUrl("/"));
    const parsed = parseList(url);
    if (!parsed.success) return Response.json(invalidParams(parsed.error.issues), { status: 400 });
    const { per_page, page, order } = parsed.data;
    // A simple product has no variations; variations come in their stored order.
    const all = isSimple(product) ? [] : product.variants;
    const sorted = order === "desc" && url.searchParams.has("order") ? [...all].reverse() : all;
    const items = sorted.slice((page - 1) * per_page, page * per_page).map((v) => wooVariation(product, v));
    meta.note = `${product.sku}: ${items.length} of ${all.length}`;
    return Response.json(items, { headers: pagingHeaders(url, all.length, per_page, page) });
  });
}
