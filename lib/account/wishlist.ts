import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { products, wishlistItems } from "@/lib/db/schema";

export async function wishlistProductIds(customerId: string): Promise<number[]> {
  const rows = await getDb()
    .select({ productId: wishlistItems.productId })
    .from(wishlistItems)
    .where(eq(wishlistItems.customerId, customerId))
    .orderBy(desc(wishlistItems.createdAt))
    .all();
  return rows.map((r) => r.productId);
}

export async function isWishlisted(customerId: string, productId: number): Promise<boolean> {
  const row = await getDb()
    .select({ productId: wishlistItems.productId })
    .from(wishlistItems)
    .where(and(eq(wishlistItems.customerId, customerId), eq(wishlistItems.productId, productId)))
    .get();
  return Boolean(row);
}

/** Adds or removes a product; returns whether it is saved afterwards. Unknown products are refused. */
export async function setWishlisted(customerId: string, productId: number, saved: boolean): Promise<boolean | null> {
  const db = getDb();
  const product = await db.select({ id: products.id }).from(products).where(eq(products.id, productId)).get();
  if (!product) return null;
  if (saved) {
    await db.insert(wishlistItems).values({ customerId, productId, createdAt: new Date() }).onConflictDoNothing();
  } else {
    await db
      .delete(wishlistItems)
      .where(and(eq(wishlistItems.customerId, customerId), eq(wishlistItems.productId, productId)));
  }
  return saved;
}
