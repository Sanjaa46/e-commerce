import "server-only";
import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { deliveryAreas, orderEvents, orderLines, orders, payments } from "@/lib/db/schema";

/*
 * Orders as the account area, the order tracker and the checkout result pages show
 * them. Lines keep the name, options and price they were bought at.
 */

export type OrderSummary = {
  number: string;
  status: (typeof orders.$inferSelect)["status"];
  placedAt: Date;
  total: number;
  itemCount: number;
  paymentMethod: (typeof orders.$inferSelect)["paymentMethod"];
};

export async function customerOrders(customerId: string, limit = 100): Promise<OrderSummary[]> {
  return getDb()
    .select({
      number: orders.number,
      status: orders.status,
      placedAt: orders.placedAt,
      total: orders.total,
      paymentMethod: orders.paymentMethod,
      itemCount: sql<number>`(select coalesce(sum(${orderLines.qty}), 0) from ${orderLines} where ${orderLines.orderId} = ${orders.id})`,
    })
    .from(orders)
    .where(eq(orders.customerId, customerId))
    .orderBy(desc(orders.placedAt))
    .limit(limit)
    .all();
}

export type OrderDetail = NonNullable<Awaited<ReturnType<typeof orderDetail>>>;

async function orderDetail(where: SQL | undefined) {
  const db = getDb();
  const order = await db.select().from(orders).where(where).get();
  if (!order) return null;
  const [lines, events, paymentRows, area] = await Promise.all([
    db.select().from(orderLines).where(eq(orderLines.orderId, order.id)).orderBy(asc(orderLines.id)).all(),
    db.select().from(orderEvents).where(eq(orderEvents.orderId, order.id)).orderBy(asc(orderEvents.at)).all(),
    db.select().from(payments).where(eq(payments.orderId, order.id)).orderBy(asc(payments.id)).all(),
    db.select().from(deliveryAreas).where(eq(deliveryAreas.id, order.deliveryAreaId)).get(),
  ]);
  return { order, lines, events, payments: paymentRows, area: area ?? null };
}

/** One of the customer's own orders; null for anyone else's. */
export function customerOrder(customerId: string, number: string) {
  return orderDetail(and(eq(orders.customerId, customerId), eq(orders.number, number)));
}

/** An order found by its number and the phone it was placed with (the order tracker). */
export function orderByNumberAndPhone(number: string, phone: string) {
  return orderDetail(and(eq(orders.number, number), eq(orders.contactPhone, phone)));
}

/** An order by number alone, for pages that have already checked access. */
export function orderByNumber(number: string) {
  return orderDetail(eq(orders.number, number));
}
