import { z } from "zod";
import { addToCart, ensureCart, readCart } from "@/lib/cart/cart";
import { guardWrite, noStore, requestLocale } from "@/lib/cart/http";

const body = z.object({ variantId: z.number().int().positive(), qty: z.number().int().min(1).max(10).default(1) });

export async function POST(request: Request) {
  const refused = guardWrite(request);
  if (refused) return refused;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400, headers: noStore });
  const cartId = await ensureCart();
  const error = await addToCart(cartId, parsed.data.variantId, parsed.data.qty);
  const cart = await readCart(await requestLocale(request), cartId);
  return Response.json({ cart, error }, { status: error ? 409 : 200, headers: noStore });
}
