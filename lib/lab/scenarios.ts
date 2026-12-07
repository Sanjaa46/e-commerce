import "server-only";
import { and, eq, inArray, not, or, isNull, gt, sql } from "drizzle-orm";
import { addToCart, setPromo } from "@/lib/cart/cart";
import { MAX_LINE_QTY } from "@/lib/cart/types";
import { getDb } from "@/lib/db/client";
import { cartLines, categories, products, variants } from "@/lib/db/schema";

/*
 * /lab scenarios (docs/02 §10.10): one press puts the tester's own browser into the
 * state a playbook row needs — a cart of a given value, a logged-in persona, a brand
 * new visitor. Content and feed scenarios live in lib/content/overrides.ts and the
 * feed-break setting.
 */

/** Cart values the playbook uses: R2 just under / over 150,000₮, docs/02's 250,000₮, R8's 600,000₮. */
export const CART_TARGETS = [140_000, 160_000, 250_000, 600_000] as const;
export const DEFAULT_CART_TARGET = 250_000;
export const CART_TARGET_LIMITS = { min: 10_000, max: 5_000_000 } as const;
export const MAX_SCENARIO_ITEMS = 10;

/** Who «Log in as …» can sign in as (the back-office admin is not a storefront customer). */
export const LOGIN_PERSONAS = ["batbold", "saraa", "temuulen", "anna", "munkherdene", "ganaa"] as const;
export type LoginPersona = (typeof LOGIN_PERSONAS)[number];

export type CartCandidate = { variantId: number; price: number; max: number };
export type CartPlan = { lines: { variantId: number; qty: number; price: number }[]; total: number; items: number };

/** How far above the target a filled cart may land. */
export const CART_WINDOW = 10_000;

/**
 * The cart for a target value: the fewest pieces whose total lands in
 * [target, target + 10,000₮) — prices end in 9,000₮ or 90,000₮, so a round figure
 * would take ten pieces of socks — and if no such cart exists within `maxItems`
 * pieces, the smallest total above the target. A breadth-first search over totals
 * reaches each total with the fewest pieces first.
 */
export function planCart(candidates: CartCandidate[], target: number, maxItems = MAX_SCENARIO_ITEMS): CartPlan | null {
  const byPrice = new Map<number, CartCandidate>();
  for (const c of candidates) {
    if (c.price <= 0 || c.max <= 0) continue;
    const known = byPrice.get(c.price);
    if (!known || c.max > known.max) byPrice.set(c.price, c);
  }
  const items = [...byPrice.values()].sort((a, b) => b.price - a.price);
  const reached = new Map<number, { prev: number; item: number }>([[0, { prev: -1, item: -1 }]]);
  const uses = (sum: number) => {
    const counts = new Map<number, number>();
    for (let s = sum; s !== 0;) {
      const step = reached.get(s)!;
      counts.set(step.item, (counts.get(step.item) ?? 0) + 1);
      s = step.prev;
    }
    return counts;
  };
  let best: number | null = null;
  let frontier = [0];
  for (let level = 1; level <= maxItems && frontier.length && best === null; level++) {
    const next: number[] = [];
    for (const sum of frontier) {
      if (sum >= target) continue; // adding more only moves further from the target
      const used = uses(sum);
      items.forEach((item, i) => {
        const total = sum + item.price;
        if ((used.get(i) ?? 0) >= item.max || reached.has(total)) return;
        reached.set(total, { prev: sum, item: i });
        next.push(total);
      });
    }
    for (const total of next)
      if (total >= target && total < target + CART_WINDOW && (best === null || total < best)) best = total;
    frontier = next;
  }
  if (best === null) {
    for (const sum of reached.keys()) if (sum >= target && sum > 0 && (best === null || sum < best)) best = sum;
  }
  if (best === null) return null;
  const lines = [...uses(best)].map(([i, qty]) => ({ variantId: items[i]!.variantId, qty, price: items[i]!.price }));
  return { lines, total: best, items: lines.reduce((n, l) => n + l.qty, 0) };
}

/** Variants a shopper could put in the cart: active, listed, in stock — not the gift card or the test product. */
export async function cartCandidates(): Promise<CartCandidate[]> {
  const db = getDb();
  const hidden = (await db.select({ slug: categories.slug }).from(categories).where(eq(categories.hidden, true))).map(
    (c) => c.slug,
  );
  const hiddenChildren = hidden.length
    ? (await db.select({ slug: categories.slug }).from(categories).where(inArray(categories.parentSlug, hidden))).map(
        (c) => c.slug,
      )
    : [];
  const excluded = [...hidden, ...hiddenChildren];
  const rows = await db
    .select({
      variantId: variants.id,
      price: sql<number>`coalesce(${variants.priceMnt}, ${products.priceMnt})`,
      stock: variants.stock,
    })
    .from(variants)
    .innerJoin(products, eq(products.id, variants.productId))
    .where(
      and(
        eq(products.status, "active"),
        not(sql`${products.sku} like 'TAL-G-%'`),
        not(sql`${products.sku} like 'TAL-T-%'`),
        excluded.length ? not(inArray(products.categorySlug, excluded)) : undefined,
        or(isNull(variants.stock), gt(variants.stock, 0)),
      ),
    );
  return rows.map((r) => ({
    variantId: r.variantId,
    price: r.price,
    max: r.stock === null ? MAX_LINE_QTY : Math.min(MAX_LINE_QTY, r.stock),
  }));
}

/** Replace the cart's contents with a plan for the target value (and drop any promo code). */
export async function fillCartTo(cartId: string, target: number): Promise<CartPlan | null> {
  const plan = planCart(await cartCandidates(), target);
  await getDb().delete(cartLines).where(eq(cartLines.cartId, cartId));
  await setPromo(cartId, null);
  if (!plan) return null;
  for (const line of plan.lines) await addToCart(cartId, line.variantId, line.qty);
  return plan;
}
