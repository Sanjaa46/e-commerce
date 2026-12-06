import "server-only";
import { and, eq, gte, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { newCustomerId, normalizeEmail, parsePhone } from "@/lib/auth/identity-fields";
import { hashPassword, passwordProblem } from "@/lib/auth/password";
import { contactTaken, type SessionCustomer } from "@/lib/auth/session";
import { variantLabel } from "@/lib/catalog/labels";
import { getDb } from "@/lib/db/client";
import {
  addresses,
  cartLines,
  carts,
  customers,
  deliveryAreas,
  orderEvents,
  orderLines,
  orders,
  payments,
  products,
  promoCodes,
  variants,
  type DeliveryAddress,
  type OrderStatus,
  type PaymentMethod,
} from "@/lib/db/schema";
import { deliveryFeeFor } from "@/lib/delivery/quote";
import type { FieldErrors } from "@/lib/http/form";
import type { Locale } from "@/lib/i18n/config";
import { formatDateTime, formatMnt } from "@/lib/i18n/format";
import { localeHref } from "@/lib/i18n/href";
import { queueMail, queueSms } from "@/lib/mail/outbox";
import { evaluatePromo } from "@/lib/pricing/promo";
import { absoluteUrl } from "@/lib/site";

/*
 * Turns the visitor's cart into an order (docs/01 §6 /checkout). Everything the
 * browser sent is checked again here: prices and stock come from the database, the
 * promo is re-evaluated with the real first-order answer, and the delivery fee and
 * cash-on-delivery eligibility come from the shared delivery table.
 */

/** How long an order waits for its payment, by method (bank transfer: 24 h, docs/04). */
export const PAYMENT_WINDOW_MINUTES: Record<PaymentMethod, number | null> = {
  qpay: 15,
  card: 30,
  transfer: 24 * 60,
  cod: null,
};

const text = (max: number) => z.string().max(max);

export const checkoutInput = z.object({
  name: text(200),
  phone: text(40),
  email: text(200),
  createAccount: z.boolean(),
  password: text(200),
  deliveryType: z.enum(["delivery", "pickup"]),
  areaId: text(60),
  pickupId: text(60),
  addressId: text(20),
  khoroo: text(20),
  building: text(160),
  door: text(80),
  note: text(240),
  payment: z.enum(["qpay", "card", "transfer", "cod"]),
  orderNote: text(500),
});
export type CheckoutInput = z.infer<typeof checkoutInput>;

/** Which step of the form each field belongs to, so the page can open it on an error. */
export const FIELD_STEP: Record<string, number> = {
  name: 0,
  phone: 0,
  email: 0,
  password: 0,
  areaId: 1,
  pickupId: 1,
  addressId: 1,
  building: 1,
  payment: 2,
};

export type PlaceResult =
  | { ok: true; number: string; next: string; newCustomer: { id: string; passwordHash: string } | null }
  | { ok: false; errors: FieldErrors };

const clean = (value: string) => value.trim().replace(/\s+/g, " ");

/** drizzle's batch() wants a non-empty tuple; ours always holds the order at least. */
const nonEmpty = (items: BatchItem<"sqlite">[]) => items as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]];

async function nextOrderNumber(): Promise<string> {
  const rows = await getDb().select({ number: orders.number }).from(orders).all();
  let max = 10000;
  for (const r of rows) {
    const m = /^TAL-(\d+)$/.exec(r.number);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `TAL-${max + 1}`;
}

export async function placeOrder(
  input: CheckoutInput,
  context: { cartId: string | null; customer: SessionCustomer | null; locale: Locale; now: Date },
): Promise<PlaceResult> {
  const db = getDb();
  const { customer, locale, now } = context;
  const errors: FieldErrors = {};

  // ── Contact ──
  const name = clean(input.name);
  if (name.length < 2 || name.length > 80) errors.name = name ? "too_short" : "required";
  const phone = parsePhone(input.phone);
  if (!phone) errors.phone = input.phone.trim() ? "invalid" : "required";
  const email = input.email.trim() ? normalizeEmail(input.email) : null;
  if (input.email.trim() && !email) errors.email = "invalid";
  const createAccount = !customer && input.createAccount;
  if (createAccount) {
    const weak = passwordProblem(input.password);
    if (weak) errors.password = weak;
    if (phone && !errors.email) {
      const taken = await contactTaken(email, phone);
      if (taken) errors[taken] = "taken_login";
    }
  }

  // ── Cart, from the database ──
  const cart = context.cartId ? await db.select().from(carts).where(eq(carts.id, context.cartId)).get() : null;
  const rows = cart
    ? await db
        .select({ line: cartLines, variant: variants, product: products })
        .from(cartLines)
        .innerJoin(variants, eq(variants.id, cartLines.variantId))
        .innerJoin(products, eq(products.id, variants.productId))
        .where(eq(cartLines.cartId, cart.id))
        .orderBy(cartLines.addedAt)
        .all()
    : [];
  if (rows.length === 0) return { ok: false, errors: { form: "empty_cart" } };
  const unavailable = rows.filter(
    (r) => r.product.status !== "active" || (r.variant.stock !== null && r.variant.stock < r.line.qty),
  );
  if (unavailable.length > 0) return { ok: false, errors: { form: "out_of_stock" } };
  const digitalOnly = rows.every((r) => r.product.categorySlug === "belgiin-kart");
  if (digitalOnly && !email) errors.email = "required_for_gift";
  const subtotal = rows.reduce((sum, r) => sum + (r.variant.priceMnt ?? r.product.priceMnt) * r.line.qty, 0);

  // ── Delivery ──
  let area: typeof deliveryAreas.$inferSelect | undefined;
  let address: DeliveryAddress | null = null;
  if (input.deliveryType === "pickup") {
    area = await db.select().from(deliveryAreas).where(eq(deliveryAreas.id, input.pickupId)).get();
    if (!area || area.type !== "pickup") errors.pickupId = "required";
  } else {
    const savedId = /^\d+$/.test(input.addressId) ? Number(input.addressId) : null;
    if (savedId !== null && customer) {
      const saved = await db
        .select()
        .from(addresses)
        .where(and(eq(addresses.id, savedId), eq(addresses.customerId, customer.id)))
        .get();
      if (!saved) errors.addressId = "invalid";
      else {
        area = await db.select().from(deliveryAreas).where(eq(deliveryAreas.id, saved.areaId)).get();
        address = { khoroo: saved.khoroo, building: saved.building, door: saved.door, note: saved.note };
      }
    } else {
      area = await db.select().from(deliveryAreas).where(eq(deliveryAreas.id, input.areaId)).get();
      if (!area || area.type === "pickup") errors.areaId = "required";
      const building = clean(input.building);
      if (!digitalOnly) {
        if (building.length < 3) errors.building = building ? "too_short" : "required";
        address = {
          khoroo: clean(input.khoroo) || null,
          building,
          door: clean(input.door) || null,
          note: clean(input.note) || null,
        };
      }
    }
  }

  // ── Payment ──
  if (input.payment === "cod" && (input.deliveryType === "pickup" || !area?.cashOnDelivery || digitalOnly)) {
    errors.payment = "cod_unavailable";
  }

  // ── Promo, with the real first-order answer ──
  let discount = 0;
  let freeDelivery = false;
  let promoCode: string | null = null;
  if (cart?.promoCode) {
    const rule = await db.select().from(promoCodes).where(eq(promoCodes.code, cart.promoCode)).get();
    const previous = customer
      ? await db
          .select({ n: sql<number>`count(*)` })
          .from(orders)
          .where(eq(orders.customerId, customer.id))
          .get()
      : phone
        ? await db
            .select({ n: sql<number>`count(*)` })
            .from(orders)
            .where(eq(orders.contactPhone, phone))
            .get()
        : { n: 0 };
    const result = evaluatePromo(rule ?? undefined, {
      code: cart.promoCode,
      subtotalMnt: subtotal,
      now,
      isFirstOrder: (previous?.n ?? 0) === 0,
    });
    if (!result.ok) errors.promo = result.reason;
    else {
      discount = result.discountMnt;
      freeDelivery = result.freeDelivery;
      promoCode = result.code;
    }
  }

  if (Object.keys(errors).length > 0 || !area || !phone) return { ok: false, errors };

  const goods = Math.max(0, subtotal - discount);
  const deliveryFee = deliveryFeeFor(area, goods, { freeDelivery, digitalOnly });
  const total = goods + deliveryFee;

  // ── The account, when the guest asked for one ──
  let customerId = customer?.id ?? null;
  let newCustomer: { id: string; passwordHash: string } | null = null;
  if (createAccount) {
    const passwordHash = await hashPassword(input.password);
    newCustomer = { id: newCustomerId(), passwordHash };
    customerId = newCustomer.id;
  }

  // ── Write it all in one batch ──
  const status: OrderStatus = input.payment === "cod" ? "packing" : "awaiting_payment";
  const window = PAYMENT_WINDOW_MINUTES[input.payment];
  const paymentDeadline = window === null ? null : new Date(now.getTime() + window * 60_000);
  for (let attempt = 0; attempt < 3; attempt++) {
    const number = await nextOrderNumber();
    try {
      // One batch is one transaction. The account comes first (the order points at it);
      // every child row finds its order through the unique number.
      const orderId = sql<number>`(select ${orders.id} from ${orders} where ${orders.number} = ${number})`;
      const events: { status: string; mn: string; en: string }[] = [
        { status: "placed", mn: "Захиалга хүлээн авлаа", en: "Order received" },
        status === "packing"
          ? { status: "packing", mn: "Хүлээн авахдаа бэлнээр төлнө", en: "To be paid in cash on delivery" }
          : { status: "awaiting_payment", mn: "Төлбөр хүлээж байна", en: "Waiting for the payment" },
      ];
      await db.batch(
        nonEmpty([
          ...(newCustomer
            ? [
                db.insert(customers).values({
                  id: newCustomer.id,
                  name,
                  phone,
                  email,
                  passwordHash: newCustomer.passwordHash,
                  preferredLocale: locale,
                  createdAt: now,
                }),
              ]
            : []),
          db.insert(orders).values({
            number,
            customerId,
            contactName: name,
            contactPhone: phone,
            contactEmail: email,
            status,
            deliveryType: input.deliveryType,
            deliveryAreaId: area.id,
            deliveryAddress: input.deliveryType === "delivery" ? address : null,
            deliveryFee,
            paymentMethod: input.payment,
            promoCode,
            subtotal,
            discount,
            total,
            tracking: null,
            paymentDeadline,
            locale,
            note: clean(input.orderNote) || null,
            placedAt: now,
            updatedAt: now,
          }),
          ...rows.map((r) =>
            db.insert(orderLines).values({
              orderId,
              variantId: r.variant.id,
              productId: r.product.id,
              sku: r.variant.sku,
              nameMn: r.product.nameMn,
              nameEn: r.product.nameEn,
              optionsMn: variantLabel(r.variant, "mn"),
              optionsEn: variantLabel(r.variant, "en"),
              qty: r.line.qty,
              unitPrice: r.variant.priceMnt ?? r.product.priceMnt,
            }),
          ),
          db.insert(payments).values({
            orderId,
            method: input.payment,
            status: "pending",
            reference: number,
            amount: total,
            meta: { provider: "mock" },
            createdAt: now,
            updatedAt: now,
          }),
          ...events.map((e, i) =>
            db.insert(orderEvents).values({
              orderId,
              status: e.status,
              noteMn: e.mn,
              noteEn: e.en,
              at: new Date(now.getTime() + i),
            }),
          ),
          ...rows
            .filter((r) => r.variant.stock !== null)
            .map((r) =>
              db
                .update(variants)
                .set({ stock: sql`${variants.stock} - ${r.line.qty}` })
                .where(and(eq(variants.id, r.variant.id), gte(variants.stock, r.line.qty))),
            ),
          ...(promoCode
            ? [
                db
                  .update(promoCodes)
                  .set({ used: sql`${promoCodes.used} + 1` })
                  .where(eq(promoCodes.code, promoCode)),
              ]
            : []),
          db.delete(cartLines).where(eq(cartLines.cartId, cart!.id)),
          db.update(carts).set({ promoCode: null, customerId, updatedAt: now }).where(eq(carts.id, cart!.id)),
        ]),
      );
      await notifyPlaced({ number, name, phone, email, total, payment: input.payment, paymentDeadline, locale });
      const next = input.payment === "cod" ? `/checkout/result/${number}` : `/checkout/pay/${number}`;
      return { ok: true, number, next, newCustomer };
    } catch (error) {
      // Another order took the same number a moment earlier: take the next one.
      if (!String(error).includes("UNIQUE") || String(error).includes("customer")) throw error;
    }
  }
  return { ok: false, errors: { form: "unknown" } };
}

/** The confirmation e-mail (with the transfer details when relevant) and a text. */
async function notifyPlaced(o: {
  number: string;
  name: string;
  phone: string;
  email: string | null;
  total: number;
  payment: PaymentMethod;
  paymentDeadline: Date | null;
  locale: Locale;
}) {
  const t = await getTranslations({ locale: o.locale, namespace: "mail.order" });
  // The tracker opens the order on any device (number + phone); this browser already has it.
  const link = absoluteUrl(localeHref(`/order/track?number=${o.number}`, o.locale));
  const values = {
    name: o.name,
    number: o.number,
    total: formatMnt(o.total),
    deadline: o.paymentDeadline ? formatDateTime(o.paymentDeadline) : "",
    link,
  };
  if (o.email) {
    await queueMail({
      to: o.email,
      subject: t("subject", values),
      body: [t("body", values), t(`pay.${o.payment}`, values), t("footer", values)].join("\n\n"),
      kind: "order_placed",
      link,
      orderNumber: o.number,
    });
  }
  await queueSms({ to: o.phone, text: t("sms", values), orderRef: o.number, source: "order_placed" });
}
