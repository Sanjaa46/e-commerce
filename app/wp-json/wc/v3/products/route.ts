import { feedCatalog } from "@/lib/feeds/catalog";
import { logged } from "@/lib/lab/inbound";
import { absoluteUrl } from "@/lib/site";
import { wooAuth, wooAuthError } from "@/lib/woo/auth";
import { invalidParams, pagingHeaders, parseList } from "@/lib/woo/query";
import { WOO_STATUS, wooProduct } from "@/lib/woo/serialize";

/**
 * GET /wp-json/wc/v3/products — the WooCommerce-compatible product list Voicollo's
 * connector pages through (`per_page=100&page=N&orderby=id&order=asc[&modified_after=…]`).
 */
export async function GET(request: Request) {
  return logged("woo", request, async (meta) => {
    const auth = await wooAuth(request);
    meta.auth = auth;
    if (auth !== "ok") return wooAuthError(auth);
    // Behind a proxy the request URL is internal: page links use the public address.
    const url = new URL(new URL(request.url).pathname + new URL(request.url).search, absoluteUrl("/"));
    const parsed = parseList(url);
    if (!parsed.success) return Response.json(invalidParams(parsed.error.issues), { status: 400 });
    const q = parsed.data;
    let list = await feedCatalog();
    if (q.status !== "any") list = list.filter((p) => WOO_STATUS[p.status] === q.status);
    if (q.modified_after) list = list.filter((p) => p.updatedAt > q.modified_after!);
    const key = (p: (typeof list)[number]) =>
      q.orderby === "modified"
        ? p.updatedAt.getTime()
        : q.orderby === "title"
          ? p.name
          : q.orderby === "slug"
            ? p.slug
            : p.id;
    list.sort((a, b) => {
      const [x, y] = [key(a), key(b)];
      const c = typeof x === "string" ? x.localeCompare(String(y), "mn") : x - (y as number);
      return q.order === "asc" ? c : -c;
    });
    const pageItems = list.slice((q.page - 1) * q.per_page, q.page * q.per_page);
    meta.note = `${pageItems.length} of ${list.length}`;
    return Response.json(pageItems.map(wooProduct), { headers: pagingHeaders(url, list.length, q.per_page, q.page) });
  });
}
