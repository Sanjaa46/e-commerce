import { feedCatalog } from "@/lib/feeds/catalog";
import { logged } from "@/lib/lab/inbound";
import { wooAuth, wooAuthError, wooError } from "@/lib/woo/auth";
import { wooProduct } from "@/lib/woo/serialize";

/** GET /wp-json/wc/v3/products/{id} — one product. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return logged("woo", request, async (meta) => {
    const auth = await wooAuth(request);
    meta.auth = auth;
    if (auth !== "ok") return wooAuthError(auth);
    const id = Number((await params).id);
    const product = (await feedCatalog()).find((p) => p.id === id);
    if (!product) return wooError(404, "woocommerce_rest_product_invalid_id", "Invalid ID.");
    return Response.json(wooProduct(product), { headers: { "cache-control": "no-store" } });
  });
}
