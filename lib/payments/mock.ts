import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { PAYMENT_WINDOW_MINUTES } from "@/lib/checkout/place-order";
import { getDb } from "@/lib/db/client";
import { orderEvents, orders, payments, type PaymentMethod } from "@/lib/db/schema";
import type { Locale } from "@/lib/i18n/config";
import { formatMnt } from "@/lib/i18n/format";
import { localeHref } from "@/lib/i18n/href";
import { queueMail, queueSms } from "@/lib/mail/outbox";
import { absoluteUrl } from "@/lib/site";
import { OTP_CODE, type OnlineMethod, type PaymentStage } from "./cards";

/*
 * The mock payment gateway (docs/01 §6 /checkout/pay, build prompt M2). Nothing real
 * is charged: cards follow the test numbers in ./cards, and QPay and bank transfers
 * are settled from /lab → Төлбөр («Төлсөн болгох»).
 */

export type Order = typeof orders.$inferSelect;
export type Payment = typeof payments.$inferSelect;

/** The order's latest payment attempt. */
export async function latestPayment(orderId: number): Promise<Payment | undefined> {
  return getDb().select().from(payments).where(eq(payments.orderId, orderId)).orderBy(desc(payments.id)).get();
}

/*
 * Settling is read-check-write. The site runs as one Node process, so a per-payment
 * queue is enough to stop a double click (or the lab and the customer at once) from
 * paying an order twice.
 */
const queues = new Map<number, Promise<unknown>>();
function serialised<T>(paymentId: number, run: () => Promise<T>): Promise<T> {
  const before = queues.get(paymentId) ?? Promise.resolve();
  const next = before.then(run, run);
  const settled = next.catch(() => undefined);
  queues.set(paymentId, settled);
  void settled.then(() => {
    if (queues.get(paymentId) === settled) queues.delete(paymentId);
  });
  return next;
}

/**
 * A fresh attempt: after a failure, to switch method, or for a new QPay code. Any
 * attempt still pending is retired quietly (it was never paid), and the order gets
 * the new method's payment window.
 */
export async function newAttempt(order: Order, method: OnlineMethod, now = new Date()): Promise<Payment> {
  const db = getDb();
  const window = PAYMENT_WINDOW_MINUTES[method];
  const deadline = window === null ? null : new Date(now.getTime() + window * 60_000);
  await db.batch([
    db
      .update(payments)
      .set({ status: "failed", failureReason: "replaced", updatedAt: now })
      .where(and(eq(payments.orderId, order.id), eq(payments.status, "pending"))),
    db
      .update(orders)
      .set({ paymentMethod: method, paymentDeadline: deadline, updatedAt: now })
      .where(eq(orders.id, order.id)),
    db.insert(payments).values({
      orderId: order.id,
      method,
      status: "pending",
      reference: order.number,
      amount: order.total,
      meta: { provider: "mock" },
      createdAt: now,
      updatedAt: now,
    }),
  ]);
  return (await latestPayment(order.id))!;
}

/** Moves a pending attempt to the next stage (3-D Secure, the bank, a receipt). */
export async function setStage(
  payment: Payment,
  stage: Exclude<PaymentStage, "fresh">,
  patch: { cardLast4?: string; receiptPath?: string; meta?: Record<string, unknown> } = {},
) {
  await getDb()
    .update(payments)
    .set({
      cardLast4: patch.cardLast4 ?? payment.cardLast4,
      receiptPath: patch.receiptPath ?? payment.receiptPath,
      meta: { ...(payment.meta ?? {}), ...patch.meta, stage },
      updatedAt: new Date(),
    })
    .where(and(eq(payments.id, payment.id), eq(payments.status, "pending")));
}

/** A transfer receipt is in: the attempt waits for the shop, and the order's history says so. */
export async function attachReceipt(
  payment: Payment,
  stored: string,
  receipt: { name: string; size: number; type: string },
  now = new Date(),
) {
  const db = getDb();
  await db.batch([
    db
      .update(payments)
      .set({
        receiptPath: stored,
        meta: { ...(payment.meta ?? {}), stage: "receipt", receipt: { ...receipt, at: now.toISOString() } },
        updatedAt: now,
      })
      .where(and(eq(payments.id, payment.id), eq(payments.status, "pending"))),
    db.insert(orderEvents).values({
      orderId: payment.orderId,
      status: "receipt_uploaded",
      noteMn: `Шилжүүлгийн баримт: ${receipt.name}`,
      noteEn: `Transfer receipt: ${receipt.name}`,
      at: now,
    }),
  ]);
}

/** Counts a wrong 3-D Secure code; returns how many have been tried. */
export async function countOtpTry(payment: Payment): Promise<number> {
  const tries = Number(payment.meta?.otpTries ?? 0) + 1;
  await getDb()
    .update(payments)
    .set({ meta: { ...(payment.meta ?? {}), otpTries: tries }, updatedAt: new Date() })
    .where(eq(payments.id, payment.id));
  return tries;
}

const PAID_NOTE: Record<PaymentMethod, { mn: string; en: string }> = {
  qpay: { mn: "QPay-ээр төлөгдлөө", en: "Paid with QPay" },
  card: { mn: "Картаар төлөгдлөө", en: "Paid by card" },
  transfer: { mn: "Банкны шилжүүлэг ирлээ", en: "Bank transfer received" },
  cod: { mn: "Бэлнээр төлөгдлөө", en: "Paid in cash" },
};

const FAILED_NOTE: Record<string, { mn: string; en: string }> = {
  declined: { mn: "Банк картыг татгалзлаа", en: "The bank declined the card" },
  three_d_secure: { mn: "3-D Secure баталгаажсангүй", en: "3-D Secure was not completed" },
  lab: { mn: "Төлбөр баталгаажсангүй", en: "The payment was not confirmed" },
};

/** Settles a pending attempt: the order is paid, and the customer hears about it. */
export function markPaid(paymentId: number, extra: { cardLast4?: string } = {}): Promise<boolean> {
  return serialised(paymentId, async () => {
    const db = getDb();
    const now = new Date();
    const payment = await db.select().from(payments).where(eq(payments.id, paymentId)).get();
    if (!payment || payment.status !== "pending") return false;
    const order = await db.select().from(orders).where(eq(orders.id, payment.orderId)).get();
    if (!order) return false;
    const note = PAID_NOTE[payment.method];
    const meta: Record<string, unknown> = { ...(payment.meta ?? {}), paidAt: now.toISOString() };
    delete meta.stage;
    await db.batch([
      db
        .update(payments)
        .set({ status: "paid", cardLast4: extra.cardLast4 ?? payment.cardLast4, meta, updatedAt: now })
        .where(eq(payments.id, payment.id)),
      db
        .update(orders)
        .set({
          status: order.status === "awaiting_payment" ? "paid" : order.status,
          paymentMethod: payment.method,
          paymentDeadline: null,
          updatedAt: now,
        })
        .where(eq(orders.id, order.id)),
      db.insert(orderEvents).values({ orderId: order.id, status: "paid", noteMn: note.mn, noteEn: note.en, at: now }),
    ]);
    await notify(order, "paid");
    return true;
  });
}

/**
 * A failed attempt: the order keeps waiting and may be paid another way. Failures the
 * customer did not watch happen (the lab's «Амжилтгүй болгох») also reach them by
 * e-mail and text, with a way back to paying.
 */
export function markFailed(
  paymentId: number,
  reason: "declined" | "three_d_secure" | "lab",
  extra: { cardLast4?: string } = {},
): Promise<boolean> {
  return serialised(paymentId, async () => {
    const db = getDb();
    const now = new Date();
    const payment = await db.select().from(payments).where(eq(payments.id, paymentId)).get();
    if (!payment || payment.status !== "pending") return false;
    const note = FAILED_NOTE[reason]!;
    await db.batch([
      db
        .update(payments)
        .set({
          status: "failed",
          failureReason: reason,
          cardLast4: extra.cardLast4 ?? payment.cardLast4,
          updatedAt: now,
        })
        .where(eq(payments.id, payment.id)),
      db.insert(orderEvents).values({
        orderId: payment.orderId,
        status: "payment_failed",
        noteMn: note.mn,
        noteEn: note.en,
        at: now,
      }),
    ]);
    if (reason === "lab") {
      const order = await db.select().from(orders).where(eq(orders.id, payment.orderId)).get();
      if (order) await notify(order, "failed");
    }
    return true;
  });
}

/** The mock bank's 3-D Secure text, so testers can also find the code in /lab/outbox. */
export async function sendOtp(order: Order) {
  const t = await getTranslations({ locale: order.locale as Locale, namespace: "mail.otp" });
  await queueSms({
    to: order.contactPhone,
    text: t("sms", { code: OTP_CODE, total: formatMnt(order.total) }),
    orderRef: order.number,
    source: "card_otp",
  });
}

async function notify(order: Order, kind: "paid" | "failed") {
  const locale = order.locale as Locale;
  const t = await getTranslations({ locale, namespace: kind === "paid" ? "mail.paid" : "mail.failed" });
  // The tracker opens the order on any device (number + phone); this browser already has it.
  const link = absoluteUrl(localeHref(`/order/track?number=${order.number}`, locale));
  const values = { name: order.contactName, number: order.number, total: formatMnt(order.total), link };
  if (order.contactEmail) {
    await queueMail({
      to: order.contactEmail,
      subject: t("subject", values),
      body: t("body", values),
      kind: kind === "paid" ? "order_paid" : "payment_failed",
      link,
      orderNumber: order.number,
    });
  }
  await queueSms({
    to: order.contactPhone,
    text: t("sms", values),
    orderRef: order.number,
    source: kind === "paid" ? "order_paid" : "payment_failed",
  });
}
