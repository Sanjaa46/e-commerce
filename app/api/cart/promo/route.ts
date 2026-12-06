import { eq } from "drizzle-orm";
import { z } from "zod";
import { cartIdFromCookie, ensureCart, readCart, setPromo } from "@/lib/cart/cart";
import { guardWrite, noStore, requestLocale } from "@/lib/cart/http";
import { getDb } from "@/lib/db/client";
import { promoCodes } from "@/lib/db/schema";
import { evaluatePromo, normalizePromoCode } from "@/lib/pricing/promo";

const body = z.object({ code: z.string().trim().min(1).max(40) });

/** Apply a promo code. Codes that can never work are refused; a code short of its minimum is kept. */
export async function POST(request: Request) {
  const refused = guardWrite(request);
  if (refused) return refused;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid" }, { status: 400, headers: noStore });
  const locale = await requestLocale(request);
  const cartId = await ensureCart();
  const code = normalizePromoCode(parsed.data.code);
  const rule = await getDb().select().from(promoCodes).where(eq(promoCodes.code, code)).get();
  const cart = await readCart(locale, cartId);
  const result = evaluatePromo(rule ?? undefined, {
    code,
    subtotalMnt: cart.subtotalMnt,
    now: new Date(),
    isFirstOrder: null,
  });
  if (!result.ok && result.reason !== "min_total") {
    return Response.json({ cart, error: result.reason, code }, { status: 422, headers: noStore });
  }
  await setPromo(cartId, code);
  return Response.json({ cart: await readCart(locale, cartId), error: null }, { headers: noStore });
}

export async function DELETE(request: Request) {
  const refused = guardWrite(request);
  if (refused) return refused;
  const cartId = await cartIdFromCookie();
  if (cartId) await setPromo(cartId, null);
  return Response.json(
    { cart: await readCart(await requestLocale(request), cartId), error: null },
    { headers: noStore },
  );
}
