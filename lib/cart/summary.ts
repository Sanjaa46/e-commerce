import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import type { CartSummary } from "@/components/cart/CartContext";
import { getDb } from "@/lib/db/client";
import { cartLines, products, variants } from "@/lib/db/schema";

export const CART_COOKIE = "tal_cart";
const EMPTY: CartSummary = { count: 0, valueMnt: 0 };

/** Item count and value of the visitor's cart (the header bag and Voicollo's `cart_value`). */
export async function getCartSummary(): Promise<CartSummary> {
  const id = (await cookies()).get(CART_COOKIE)?.value;
  if (!id || !/^[A-Za-z0-9_-]{16,64}$/.test(id)) return EMPTY;
  const lines = await getDb()
    .select({ qty: cartLines.qty, variantPrice: variants.priceMnt, productPrice: products.priceMnt })
    .from(cartLines)
    .innerJoin(variants, eq(variants.id, cartLines.variantId))
    .innerJoin(products, eq(products.id, variants.productId))
    .where(eq(cartLines.cartId, id));
  return lines.reduce<CartSummary>(
    (sum, line) => ({
      count: sum.count + line.qty,
      valueMnt: sum.valueMnt + (line.variantPrice ?? line.productPrice) * line.qty,
    }),
    EMPTY,
  );
}
