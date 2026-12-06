import { z } from "zod";
import { isWishlisted, setWishlisted } from "@/lib/account/wishlist";
import { currentCustomer } from "@/lib/auth/session";
import { isSameOrigin, safeNext, seeOther } from "@/lib/http/request";

const body = z.object({
  productId: z.coerce.number().int().positive(),
  action: z.enum(["add", "remove", "toggle"]),
});

/**
 * POST /api/account/wishlist — JSON from the heart button ({ saved }), or a plain form
 * (no JavaScript, or the wishlist page's «Хасах») answered with a 303 back.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const json = (request.headers.get("content-type") ?? "").includes("application/json");
  const raw = json
    ? await request.json().catch(() => null)
    : Object.fromEntries((await request.formData().catch(() => new FormData())).entries());
  const back = safeNext(
    (raw as Record<string, unknown> | null)?.back,
    ["/product", "/account/wishlist"],
    "/account/wishlist",
  );
  const customer = await currentCustomer();
  if (!customer) {
    return json
      ? Response.json({ error: "login" }, { status: 401 })
      : seeOther(`/login?next=${encodeURIComponent(back)}`);
  }
  const parsed = body.safeParse(raw);
  if (!parsed.success) return json ? Response.json({ error: "invalid" }, { status: 400 }) : seeOther(back);
  const { productId, action } = parsed.data;
  const want = action === "toggle" ? !(await isWishlisted(customer.id, productId)) : action === "add";
  const saved = await setWishlisted(customer.id, productId, want);
  if (saved === null) return json ? Response.json({ error: "not_found" }, { status: 404 }) : seeOther(back);
  return json ? Response.json({ saved }, { headers: { "cache-control": "no-store" } }) : seeOther(back);
}
