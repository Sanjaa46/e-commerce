import "server-only";
import { randomBytes } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { getDb } from "@/lib/db/client";
import { cartLines, carts, productImages, products, promoCodes, variants } from "@/lib/db/schema";
import { variantLabel } from "@/lib/catalog/labels";
import type { Locale } from "@/lib/i18n/config";
import { evaluatePromo, normalizePromoCode } from "@/lib/pricing/promo";
import { siteUrl } from "@/lib/site";
import { EMPTY_CART, FREE_DELIVERY_FROM_MNT, MAX_LINE_QTY, type CartLineView, type CartView } from "./types";

/*
 * The visitor's cart: a row in `cart`, found through the httpOnly `tal_cart`
 * cookie (a random 144-bit id). Prices are always read from the catalog, never
 * trusted from the browser.
 */

export const CART_COOKIE = "tal_cart";
const CART_ID = /^[A-Za-z0-9_-]{16,64}$/;
const CART_MAX_AGE = 60 * 60 * 24 * 60;

export async function cartIdFromCookie(): Promise<string | null> {
  const id = (await cookies()).get(CART_COOKIE)?.value;
  return id && CART_ID.test(id) ? id : null;
}

/** Find the visitor's cart or create one (and set the cookie). Route handlers only. */
export async function ensureCart(): Promise<string> {
  const existing = await cartIdFromCookie();
  const db = getDb();
  if (existing) {
    const row = await db.select({ id: carts.id }).from(carts).where(eq(carts.id, existing)).get();
    if (row) return row.id;
  }
  const id = randomBytes(18).toString("base64url");
  const now = new Date();
  await db.insert(carts).values({ id, createdAt: now, updatedAt: now });
  (await cookies()).set(CART_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: CART_MAX_AGE,
    secure: process.env.NODE_ENV === "production" && siteUrl().startsWith("https://"),
  });
  return id;
}

export async function readCart(locale: Locale, cartId?: string | null): Promise<CartView> {
  const id = cartId === undefined ? await cartIdFromCookie() : cartId;
  if (!id) return EMPTY_CART;
  const db = getDb();
  const cart = await db.select().from(carts).where(eq(carts.id, id)).get();
  if (!cart) return EMPTY_CART;
  const rows = await db
    .select({ line: cartLines, variant: variants, product: products })
    .from(cartLines)
    .innerJoin(variants, eq(variants.id, cartLines.variantId))
    .innerJoin(products, eq(products.id, variants.productId))
    .where(eq(cartLines.cartId, id))
    .orderBy(cartLines.addedAt);
  const productIds = [...new Set(rows.map((r) => r.product.id))];
  const images = productIds.length
    ? await db
        .select({ productId: productImages.productId, path: productImages.path })
        .from(productImages)
        .where(and(inArray(productImages.productId, productIds), eq(productImages.sort, 1)))
    : [];
  const imageOf = new Map(images.map((i) => [i.productId, i.path]));

  const lines: CartLineView[] = rows.map(({ line, variant, product }) => {
    const unit = variant.priceMnt ?? product.priceMnt;
    const maxQty = variant.stock === null ? MAX_LINE_QTY : Math.max(0, Math.min(MAX_LINE_QTY, variant.stock));
    return {
      id: line.id,
      variantId: variant.id,
      sku: variant.sku,
      slug: product.slug,
      name: locale === "en" ? product.nameEn : product.nameMn,
      options: variantLabel(variant, locale),
      image: imageOf.get(product.id) ?? null,
      unitPriceMnt: unit,
      compareAtMnt: variant.priceMnt === null ? product.compareAtPriceMnt : null,
      qty: line.qty,
      lineTotalMnt: unit * line.qty,
      stock: variant.stock,
      maxQty,
      available: product.status === "active" && (variant.stock === null || variant.stock >= line.qty),
    };
  });
  const subtotal = lines.reduce((sum, l) => sum + l.lineTotalMnt, 0);
  const count = lines.reduce((sum, l) => sum + l.qty, 0);

  let promo: CartView["promo"] = null;
  let discount = 0;
  if (cart.promoCode) {
    const row = await db.select().from(promoCodes).where(eq(promoCodes.code, cart.promoCode)).get();
    const result = evaluatePromo(row ?? undefined, {
      code: cart.promoCode,
      subtotalMnt: subtotal,
      now: new Date(),
      isFirstOrder: null,
    });
    if (result.ok) {
      discount = result.discountMnt;
      promo = {
        code: result.code,
        ok: true,
        discountMnt: result.discountMnt,
        freeDelivery: result.freeDelivery,
        conditions: result.conditions,
      };
    } else {
      promo = { code: result.code, ok: false, reason: result.reason, minTotalMnt: result.minTotalMnt };
    }
  }
  const value = Math.max(0, subtotal - discount);
  return {
    lines,
    count,
    subtotalMnt: subtotal,
    discountMnt: discount,
    valueMnt: value,
    promo,
    freeDeliveryFromMnt: FREE_DELIVERY_FROM_MNT,
    toFreeDeliveryMnt: promo?.ok && promo.freeDelivery ? 0 : Math.max(0, FREE_DELIVERY_FROM_MNT - value),
  };
}

async function touch(cartId: string) {
  await getDb().update(carts).set({ updatedAt: new Date() }).where(eq(carts.id, cartId));
}

export type CartError = "unknown_variant" | "unavailable" | "sold_out" | "not_in_cart";

export async function addToCart(cartId: string, variantId: number, qty: number): Promise<CartError | null> {
  const db = getDb();
  const row = await db
    .select({ variant: variants, status: products.status })
    .from(variants)
    .innerJoin(products, eq(products.id, variants.productId))
    .where(eq(variants.id, variantId))
    .get();
  if (!row) return "unknown_variant";
  if (row.status !== "active") return "unavailable";
  const max = row.variant.stock === null ? MAX_LINE_QTY : Math.min(MAX_LINE_QTY, row.variant.stock);
  if (max <= 0) return "sold_out";
  const wanted = Math.max(1, Math.min(qty, max));
  await db
    .insert(cartLines)
    .values({ cartId, variantId, qty: wanted, addedAt: new Date() })
    .onConflictDoUpdate({
      target: [cartLines.cartId, cartLines.variantId],
      set: { qty: sql`min(${cartLines.qty} + ${wanted}, ${max})` },
    });
  await touch(cartId);
  return null;
}

export async function setLineQty(cartId: string, lineId: number, qty: number): Promise<CartError | null> {
  const db = getDb();
  const row = await db
    .select({ line: cartLines, stock: variants.stock })
    .from(cartLines)
    .innerJoin(variants, eq(variants.id, cartLines.variantId))
    .where(and(eq(cartLines.id, lineId), eq(cartLines.cartId, cartId)))
    .get();
  if (!row) return "not_in_cart";
  if (qty <= 0) {
    await db.delete(cartLines).where(eq(cartLines.id, lineId));
  } else {
    const max = row.stock === null ? MAX_LINE_QTY : Math.max(1, Math.min(MAX_LINE_QTY, row.stock));
    await db
      .update(cartLines)
      .set({ qty: Math.min(qty, max) })
      .where(eq(cartLines.id, lineId));
  }
  await touch(cartId);
  return null;
}

export async function setPromo(cartId: string, code: string | null) {
  await getDb()
    .update(carts)
    .set({ promoCode: code ? normalizePromoCode(code) : null, updatedAt: new Date() })
    .where(eq(carts.id, cartId));
}
