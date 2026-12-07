import "server-only";
import { asc } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { categories, productImages, products, variants } from "@/lib/db/schema";
import { absoluteUrl } from "@/lib/site";
import type { FeedProduct } from "./model";

/*
 * The catalog as every machine path reads it (docs/03 §2: feeds, the Excel and CSV
 * files, the WooCommerce mock and the public API push): from the database, so an
 * /admin edit shows everywhere at once. Mongolian names; absolute addresses.
 */
export async function feedCatalog(): Promise<FeedProduct[]> {
  const db = getDb();
  const [productRows, variantRows, imageRows, categoryRows] = await Promise.all([
    db.select().from(products).orderBy(asc(products.id)).all(),
    db.select().from(variants).orderBy(asc(variants.productId), asc(variants.sort), asc(variants.id)).all(),
    db.select().from(productImages).orderBy(asc(productImages.productId), asc(productImages.sort)).all(),
    db
      .select({ slug: categories.slug, path: categories.pathMn })
      .from(categories)
      .orderBy(asc(categories.sort), asc(categories.slug))
      .all(),
  ]);
  const categoryPath = new Map(categoryRows.map((c) => [c.slug, c.path]));
  const categoryId = new Map(categoryRows.map((c, i) => [c.slug, i + 1]));
  const variantsOf = new Map<number, typeof variantRows>();
  for (const v of variantRows) variantsOf.set(v.productId, [...(variantsOf.get(v.productId) ?? []), v]);
  const imagesOf = new Map<number, string[]>();
  for (const i of imageRows) imagesOf.set(i.productId, [...(imagesOf.get(i.productId) ?? []), absoluteUrl(i.path)]);

  return productRows.map((p) => {
    const own = variantsOf.get(p.id) ?? [];
    return {
      id: p.id,
      sku: p.sku,
      slug: p.slug,
      name: p.nameMn,
      brand: p.brand,
      category: categoryPath.get(p.categorySlug) ?? p.categorySlug,
      categorySlug: p.categorySlug,
      categoryId: categoryId.get(p.categorySlug) ?? 0,
      description: p.descriptionMn,
      material: p.materialMn,
      url: absoluteUrl(`/product/${p.slug}`),
      status: p.status,
      priceMnt: p.priceMnt,
      compareAtMnt: p.compareAtPriceMnt !== null && p.compareAtPriceMnt > p.priceMnt ? p.compareAtPriceMnt : null,
      images: imagesOf.get(p.id) ?? [],
      updatedAt: new Date(Math.max(p.updatedAt.getTime(), ...own.map((v) => v.updatedAt.getTime()))),
      variants: own.map((v) => {
        const priceMnt = v.priceMnt ?? p.priceMnt;
        const options: Record<string, string> = {};
        if (v.size) options.size = v.size;
        if (v.colorMn) options.color = v.colorMn;
        if (v.amountLabel) options.amount = v.amountLabel;
        return {
          id: v.id,
          sku: v.sku,
          priceMnt,
          // A variant with its own price (a gift card amount) is never "on sale".
          compareAtMnt:
            v.priceMnt === null && p.compareAtPriceMnt !== null && p.compareAtPriceMnt > priceMnt
              ? p.compareAtPriceMnt
              : null,
          stock: v.stock,
          options,
          size: v.size,
          color: v.colorMn,
          amount: v.amountLabel,
        };
      }),
    };
  });
}
