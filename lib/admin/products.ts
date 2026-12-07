import "server-only";
import { asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import {
  cartLines,
  orderLines,
  productImages,
  products,
  reviews,
  storeStock,
  variants,
  wishlistItems,
} from "@/lib/db/schema";
import { sendProductWebhook, type WebhookResult } from "@/lib/woo/webhooks";

/*
 * Product edits in the mock back office (docs/03 §2.3): price, old price, status and
 * stock; a copy as a new product; deletion. Each save sends the WooCommerce-style
 * webhook Voicollo's source listens for, and every machine path (feeds, the Woo API,
 * the public API push) shows the change at once, as they all read the database.
 */

const whole = (max: number) => z.coerce.number().int().min(0).max(max);
const optional = (max: number) => z.union([z.literal(""), whole(max)]);

export const productEdit = z
  .object({
    price: whole(100_000_000),
    compare_at: optional(100_000_000),
    status: z.enum(["active", "hidden", "draft"]),
    variants: z.array(z.object({ id: z.number().int(), stock: optional(1_000_000), price: optional(100_000_000) })),
  })
  .refine((v) => v.compare_at === "" || v.compare_at > v.price, { message: "compare_at", path: ["compare_at"] });
export type ProductEdit = z.infer<typeof productEdit>;

/** Reads `stock_<variant id>` and `price_<variant id>` fields next to the product's own. */
export function readProductForm(data: FormData, variantIds: number[]) {
  return productEdit.safeParse({
    price: String(data.get("price") ?? ""),
    compare_at: String(data.get("compare_at") ?? "").trim(),
    status: data.get("status"),
    variants: variantIds.map((id) => ({
      id,
      stock: String(data.get(`stock_${id}`) ?? "").trim(),
      price: String(data.get(`price_${id}`) ?? "").trim(),
    })),
  });
}

export async function productWithVariants(id: number) {
  const db = getDb();
  const product = await db.select().from(products).where(eq(products.id, id)).get();
  if (!product) return null;
  const own = await db
    .select()
    .from(variants)
    .where(eq(variants.productId, id))
    .orderBy(asc(variants.sort), asc(variants.id))
    .all();
  return { product, variants: own };
}

/**
 * Saves and announces the change. A variant whose stock is not counted stays that
 * way; only a variant with its own price (a gift card amount) takes a price.
 */
export async function saveProduct(id: number, edit: ProductEdit): Promise<{ webhook: WebhookResult } | null> {
  const current = await productWithVariants(id);
  if (!current) return null;
  const db = getDb();
  const now = new Date();
  const byId = new Map(edit.variants.map((v) => [v.id, v]));
  await db.batch([
    db
      .update(products)
      .set({
        priceMnt: edit.price,
        compareAtPriceMnt: edit.compare_at === "" ? null : edit.compare_at,
        status: edit.status,
        updatedAt: now,
      })
      .where(eq(products.id, id)),
    ...current.variants.map((v) => {
      const change = byId.get(v.id);
      return db
        .update(variants)
        .set({
          stock: v.stock === null ? null : change?.stock === "" || change?.stock === undefined ? v.stock : change.stock,
          priceMnt:
            v.priceMnt === null
              ? null
              : change?.price === "" || change?.price === undefined
                ? v.priceMnt
                : change.price,
          updatedAt: now,
        })
        .where(eq(variants.id, v.id));
    }),
  ]);
  return { webhook: await sendProductWebhook("product.updated", id, { cause: "admin save" }) };
}

/** A copy as a new draft product (its SKUs get a -COPYn suffix): Voicollo hears product.created. */
export async function duplicateProduct(
  id: number,
): Promise<{ id: number; sku: string; webhook: WebhookResult } | null> {
  const current = await productWithVariants(id);
  if (!current) return null;
  const db = getDb();
  const { product } = current;
  let n = 1;
  while (
    await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.sku, `${product.sku}-COPY${n}`))
      .get()
  )
    n++;
  const suffix = `-COPY${n}`;
  const now = new Date();
  const { id: _id, ...rest } = product;
  void _id;
  const [created] = await db
    .insert(products)
    .values({
      ...rest,
      sku: `${product.sku}${suffix}`,
      slug: `${product.slug}-copy-${n}`,
      nameMn: `${product.nameMn} (хуулбар ${n})`,
      nameEn: `${product.nameEn} (copy ${n})`,
      status: "draft",
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: products.id });
  const newId = created!.id;
  const images = await db.select().from(productImages).where(eq(productImages.productId, id)).all();
  const statements = [
    ...current.variants.map((v) => {
      const { id: _vid, ...variant } = v;
      void _vid;
      return db.insert(variants).values({
        ...variant,
        productId: newId,
        sku: v.sku.startsWith(product.sku)
          ? `${product.sku}${suffix}${v.sku.slice(product.sku.length)}`
          : `${v.sku}${suffix}`,
        updatedAt: now,
      });
    }),
    ...images.map((img) => {
      const { id: _iid, ...image } = img;
      void _iid;
      return db.insert(productImages).values({ ...image, productId: newId });
    }),
  ];
  if (statements.length) await db.batch(statements as [(typeof statements)[number], ...(typeof statements)[number][]]);
  return {
    id: newId,
    sku: `${product.sku}${suffix}`,
    webhook: await sendProductWebhook("product.created", newId, { cause: "admin copy" }),
  };
}

/** Removes the product and what hangs off it; past orders keep their lines. Voicollo hears product.deleted. */
export async function deleteProduct(id: number): Promise<{ sku: string; webhook: WebhookResult } | null> {
  const current = await productWithVariants(id);
  if (!current) return null;
  const db = getDb();
  const variantIds = current.variants.map((v) => v.id);
  const ids = variantIds.length ? variantIds : [-1];
  await db.batch([
    db.update(orderLines).set({ productId: null, variantId: null }).where(eq(orderLines.productId, id)),
    db.update(orderLines).set({ variantId: null }).where(inArray(orderLines.variantId, ids)),
    db.delete(storeStock).where(inArray(storeStock.variantId, ids)),
    db.delete(cartLines).where(inArray(cartLines.variantId, ids)),
    db.delete(wishlistItems).where(eq(wishlistItems.productId, id)),
    db.delete(reviews).where(eq(reviews.productId, id)),
    db.delete(productImages).where(eq(productImages.productId, id)),
    db.delete(variants).where(eq(variants.productId, id)),
    db.delete(products).where(eq(products.id, id)),
  ]);
  return {
    sku: current.product.sku,
    webhook: await sendProductWebhook("product.deleted", id, { cause: "admin delete" }),
  };
}

/** For the list: every product with its counted stock (null when nothing is counted). */
export async function productList() {
  return getDb()
    .select({
      id: products.id,
      sku: products.sku,
      name: products.nameMn,
      priceMnt: products.priceMnt,
      compareAtMnt: products.compareAtPriceMnt,
      status: products.status,
      stock: sql<
        number | null
      >`(select sum(${variants.stock}) from ${variants} where ${variants.productId} = ${products.id})`,
      variantCount: sql<number>`(select count(*) from ${variants} where ${variants.productId} = ${products.id})`,
    })
    .from(products)
    .orderBy(asc(products.id))
    .all();
}
