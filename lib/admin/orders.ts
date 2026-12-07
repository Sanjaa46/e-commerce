import "server-only";
import { and, eq, isNotNull, lt, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { ORDER_STATUSES, orderEvents, orderLines, orders, payments, variants, type OrderStatus } from "@/lib/db/schema";
import { queueSms } from "@/lib/mail/outbox";

/*
 * The shop's side of its own orders (TAL-…): moving an order on, and cancelling the
 * unpaid ones whose payment window has passed, which gives their stock back
 * (PROGRESS known issue from M2).
 */

export const ADMIN_STATUSES = ORDER_STATUSES;

const NOTE: Record<OrderStatus, { mn: string; en: string }> = {
  awaiting_payment: { mn: "Төлбөр хүлээж буй", en: "Awaiting payment" },
  paid: { mn: "Төлбөрийг дэлгүүр баталгаажууллаа", en: "Payment confirmed by the shop" },
  packing: { mn: "Бэлтгэж эхэллээ", en: "Packing started" },
  shipped: { mn: "Хүргэлтэд гарлаа", en: "Out for delivery" },
  delivered: { mn: "Хүргэгдлээ", en: "Delivered" },
  cancelled: { mn: "Захиалга цуцлагдлаа", en: "Order cancelled" },
  returned: { mn: "Буцаалт хүлээн авлаа", en: "Return received" },
};

const SMS: Partial<Record<OrderStatus, (n: string) => string>> = {
  shipped: (n) => `ТАЛ: таны ${n} захиалга хүргэлтэд гарлаа. Хүргэгч очихоос өмнө залгана.`,
  delivered: (n) => `ТАЛ: таны ${n} захиалга хүргэгдлээ. Баярлалаа!`,
  cancelled: (n) => `ТАЛ: таны ${n} захиалга цуцлагдлаа. Асуух зүйл байвал сайтын чатаар бичнэ үү.`,
};

/** Stock goes back to the shelf for orders cancelled before they left. */
const HOLDS_STOCK: OrderStatus[] = ["awaiting_payment", "paid", "packing"];

export async function setOrderStatus(number: string, status: OrderStatus, reason?: { mn: string; en: string }) {
  const db = getDb();
  const order = await db.select().from(orders).where(eq(orders.number, number)).get();
  if (!order) return null;
  if (order.status === status) return { previous: order.status, released: 0 };
  const now = new Date();
  const note = reason ?? NOTE[status];
  const lines =
    status === "cancelled" && HOLDS_STOCK.includes(order.status)
      ? await db
          .select()
          .from(orderLines)
          .where(and(eq(orderLines.orderId, order.id), isNotNull(orderLines.variantId)))
          .all()
      : [];
  await db.batch([
    db
      .update(orders)
      .set({ status, paymentDeadline: status === "awaiting_payment" ? order.paymentDeadline : null, updatedAt: now })
      .where(eq(orders.id, order.id)),
    db.insert(orderEvents).values({ orderId: order.id, status, noteMn: note.mn, noteEn: note.en, at: now }),
    ...(status === "cancelled"
      ? [
          db
            .update(payments)
            .set({ status: "failed", failureReason: "cancelled", updatedAt: now })
            .where(and(eq(payments.orderId, order.id), eq(payments.status, "pending"))),
        ]
      : []),
    ...lines.map((l) =>
      db
        .update(variants)
        .set({ stock: sql`${variants.stock} + ${l.qty}`, updatedAt: now })
        .where(and(eq(variants.id, l.variantId!), isNotNull(variants.stock))),
    ),
  ]);
  const text = SMS[status]?.(order.number);
  if (text) await queueSms({ to: order.contactPhone, text, orderRef: order.number, source: "admin_status" });
  return { previous: order.status, released: lines.reduce((n, l) => n + l.qty, 0) };
}

/** Unpaid orders whose payment window has passed: cancelled, their stock given back. */
export async function cancelExpiredUnpaid(now = new Date()): Promise<string[]> {
  const expired = await getDb()
    .select({ number: orders.number })
    .from(orders)
    .where(
      and(eq(orders.status, "awaiting_payment"), isNotNull(orders.paymentDeadline), lt(orders.paymentDeadline, now)),
    )
    .all();
  for (const o of expired) {
    await setOrderStatus(o.number, "cancelled", {
      mn: "Төлбөрийн хугацаа дууссан тул цуцлагдлаа",
      en: "Cancelled: the payment window passed",
    });
  }
  return expired.map((o) => o.number);
}
