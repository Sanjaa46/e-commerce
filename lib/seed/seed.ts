import { createHash } from "node:crypto";
import { getTableName, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { hashPassword } from "@/lib/auth/password";
import { variantLabel } from "@/lib/catalog/labels";
import { getDb, type Db } from "@/lib/db/client";
import * as t from "@/lib/db/schema";
import { deliveryFeeFor } from "@/lib/delivery/quote";
import {
  expandImages,
  optionAxes,
  reviewPicks,
  reviewPoolFor,
  specsFor,
  storeStockFor,
  type ExpandedVariant,
} from "@/lib/fixtures/catalog";
import { loadFixtures, type Fixtures } from "@/lib/fixtures/load";
import type { ProductFixture } from "@/lib/fixtures/schemas";
import { formatDate, formatPhone, ubIsoDate, ubParts, UB_OFFSET_MINUTES } from "@/lib/i18n/format";
import { evaluatePromo, type PromoRule } from "@/lib/pricing/promo";
import { intBetween, seededRandom } from "@/lib/random";

/*
 * Seeds the database from the fixtures (docs/04). Deterministic: the same `now`
 * gives the same rows. Relative fixture times ("7 days ago at 14:12") are resolved
 * in Ulaanbaatar time against `now`. Everything is written in one batch (one
 * transaction), so a reset never leaves the shop half-empty.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const VARIANT_ID_BASE = 1001;

export type SeedResult = {
  products: number;
  variants: number;
  images: number;
  reviews: number;
  customers: number;
  orders: number;
};

/** UTC instant of 00:00 in Ulaanbaatar on the day `now` falls on there. */
function ubMidnight(now: Date): number {
  const p = ubParts(now);
  return Date.UTC(p.year, p.month - 1, p.day) - UB_OFFSET_MINUTES * MINUTE;
}

/** "N days ago at HH:MM", Ulaanbaatar time. */
function ubAt(now: Date, daysAgo: number, clock: string): Date {
  const [h, m] = clock.split(":").map(Number) as [number, number];
  return new Date(ubMidnight(now) - daysAgo * DAY + (h * 60 + m) * MINUTE);
}

/** UTC instant of an Ulaanbaatar calendar date at a wall-clock time. */
function ubDate(iso: string, clock = "00:00"): Date {
  const [y, mo, d] = iso.split("-").map(Number) as [number, number, number];
  const [h, mi] = clock.split(":").map(Number) as [number, number];
  return new Date(Date.UTC(y, mo - 1, d, h, mi) - UB_OFFSET_MINUTES * MINUTE);
}

function deterministicSalt(id: string): Buffer {
  return createHash("sha256").update(`tal-seed-salt:${id}`).digest().subarray(0, 16);
}

function chunk<T>(rows: T[], size = 200): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

/** Tables a data reset clears, children first. */
const DATA_TABLES = [
  t.cartLines,
  t.carts,
  t.orderEvents,
  t.payments,
  t.orderLines,
  t.orders,
  t.wishlistItems,
  t.addresses,
  t.passwordResetTokens,
  t.customers,
  t.reviews,
  t.productImages,
  t.storeStock,
  t.variants,
  t.products,
  t.categories,
  t.services,
  t.staff,
  t.stores,
  t.deliveryAreas,
  t.promoCodes,
  t.contentOverrides,
  t.callbackRequests,
] as const;

/** Observation tables (/lab logs and the Voicollo mirrors); cleared only on request. */
const LOG_TABLES = [
  t.voicolloEvents,
  t.outboundCalls,
  t.inboundCalls,
  t.toolCalls,
  t.mailOutbox,
  t.smsOutbox,
  t.visits,
  t.contextLogs,
  t.voicolloOrders,
  t.voicolloBookings,
  t.voicolloCustomers,
] as const;

type Statement = BatchItem<"sqlite">;

type Rows = {
  categories: (typeof t.categories.$inferInsert)[];
  products: (typeof t.products.$inferInsert)[];
  variants: (typeof t.variants.$inferInsert)[];
  storeStock: (typeof t.storeStock.$inferInsert)[];
  images: (typeof t.productImages.$inferInsert)[];
  reviews: (typeof t.reviews.$inferInsert)[];
  stores: (typeof t.stores.$inferInsert)[];
  staff: (typeof t.staff.$inferInsert)[];
  services: (typeof t.services.$inferInsert)[];
  areas: (typeof t.deliveryAreas.$inferInsert)[];
  promos: (typeof t.promoCodes.$inferInsert)[];
  customers: (typeof t.customers.$inferInsert)[];
  addresses: (typeof t.addresses.$inferInsert)[];
  wishlist: (typeof t.wishlistItems.$inferInsert)[];
  orders: (typeof t.orders.$inferInsert)[];
  orderLines: (typeof t.orderLines.$inferInsert)[];
  payments: (typeof t.payments.$inferInsert)[];
  events: (typeof t.orderEvents.$inferInsert)[];
};

export async function buildSeedRows(f: Fixtures, now: Date): Promise<Rows> {
  const rows: Rows = {
    categories: [],
    products: [],
    variants: [],
    storeStock: [],
    images: [],
    reviews: [],
    stores: [],
    staff: [],
    services: [],
    areas: [],
    promos: [],
    customers: [],
    addresses: [],
    wishlist: [],
    orders: [],
    orderLines: [],
    payments: [],
    events: [],
  };

  // ── Catalog ──
  const categoryBySlug = new Map(f.categories.map((c) => [c.slug, c]));
  for (const c of f.categories) {
    const parent = c.parent ? categoryBySlug.get(c.parent) : undefined;
    rows.categories.push({
      slug: c.slug,
      parentSlug: c.parent ?? null,
      nameMn: c.name.mn,
      nameEn: c.name.en,
      pathMn: parent ? `${parent.name.mn} > ${c.name.mn}` : c.name.mn,
      pathEn: parent ? `${parent.name.en} > ${c.name.en}` : c.name.en,
      descriptionMn: c.description?.mn ?? null,
      descriptionEn: c.description?.en ?? null,
      sort: c.sort,
      hidden: c.hidden ?? false,
    });
  }

  const productIdBySku = new Map<string, number>();
  const variantBySku = new Map<string, { id: number; productId: number; v: ExpandedVariant; p: ProductFixture }>();
  let nextVariantId = VARIANT_ID_BASE;
  f.products.forEach((p, index) => {
    const id = index + 1;
    productIdBySku.set(p.sku, id);
    const createdAt = ubAt(now, p.created_days_ago, "10:00");
    const care = f.notes.care[p.care]!;
    const delivery = f.notes.delivery[p.delivery ?? "standard"]!;
    rows.products.push({
      id,
      sku: p.sku,
      slug: p.slug,
      nameMn: p.name.mn,
      nameEn: p.name.en,
      descriptionMn: p.description.mn,
      descriptionEn: p.description.en,
      brand: "ТАЛ",
      categorySlug: p.category,
      materialMn: p.material.mn,
      materialEn: p.material.en,
      originMn: p.origin.mn,
      originEn: p.origin.en,
      fitMn: p.fit?.mn ?? null,
      fitEn: p.fit?.en ?? null,
      careMn: care.mn,
      careEn: care.en,
      deliveryNoteMn: delivery.mn,
      deliveryNoteEn: delivery.en,
      specs: specsFor(p),
      priceMnt: p.price_mnt,
      compareAtPriceMnt: p.compare_at_price_mnt ?? null,
      status: p.status,
      featured: p.featured,
      tags: p.tags,
      sizeGuide: p.size_guide,
      optionAxes: optionAxes(p),
      createdAt,
      updatedAt: createdAt,
    });

    for (const v of f.variantsBySku.get(p.sku)!) {
      const variantId = nextVariantId++;
      variantBySku.set(v.sku, { id: variantId, productId: id, v, p });
      rows.variants.push({
        id: variantId,
        sku: v.sku,
        productId: id,
        size: v.size,
        colorKey: v.colorKey,
        colorMn: v.colorMn,
        colorEn: v.colorEn,
        colorHex: v.colorHex,
        amountLabel: v.amountLabel,
        priceMnt: v.priceMnt,
        stock: v.stock,
        sort: v.sort,
        updatedAt: createdAt,
      });
      for (const store of f.stores) {
        const qty = storeStockFor(p, v, store.slug);
        if (qty !== null) rows.storeStock.push({ variantId, storeSlug: store.slug, qty });
      }
    }

    for (const image of expandImages(p)) {
      rows.images.push({
        productId: id,
        path: image.path,
        kind: image.kind,
        altMn: image.alt.mn,
        altEn: image.alt.en,
        sort: image.n,
      });
    }

    const pool = f.reviews.pools[reviewPoolFor(p.category)]!;
    const picks = reviewPicks(p, pool.length);
    const usedAuthors = new Set<string>();
    picks.forEach((poolIndex, k) => {
      const review = pool[poolIndex]!;
      const random = seededRandom(`review:${p.sku}:${k}`);
      const authors = f.reviews.authors[review.lang];
      let author = authors[intBetween(random, 0, authors.length - 1)]!;
      for (let i = 0; usedAuthors.has(author) && i < authors.length; i++)
        author = authors[(authors.indexOf(author) + 1) % authors.length]!;
      usedAuthors.add(author);
      // Spread reviews between the product's launch and yesterday, oldest first.
      const span = Math.max(1, p.created_days_ago - 1);
      const daysAgo = Math.max(1, Math.round((span * (picks.length - k)) / (picks.length + 1)));
      const clock = `${String(intBetween(random, 8, 22)).padStart(2, "0")}:${String(intBetween(random, 0, 59)).padStart(2, "0")}`;
      rows.reviews.push({
        productId: id,
        author,
        rating: review.rating,
        body: review.body,
        lang: review.lang,
        fit: review.fit ?? null,
        createdAt: ubAt(now, daysAgo, clock),
      });
    });
  });

  // ── Stores, services, delivery, promos ──
  const closed = f.calendar.closed.map((c) => c.date);
  for (const s of f.stores) {
    rows.stores.push({
      slug: s.slug,
      nameMn: s.name.mn,
      nameEn: s.name.en,
      addressMn: s.address.mn,
      addressEn: s.address.en,
      district: s.district,
      phone: s.phone,
      hours: s.hours,
      closedDates: closed,
      isPickup: s.is_pickup,
      services: s.services,
      noteMn: s.note.mn,
      noteEn: s.note.en,
      sort: s.sort,
    });
  }
  for (const s of f.staff) {
    rows.staff.push({
      slug: s.slug,
      name: s.name,
      roleMn: s.role.mn,
      roleEn: s.role.en,
      shifts: s.shifts,
      daysOff: s.days_off,
    });
  }
  for (const s of f.services) {
    rows.services.push({
      slug: s.slug,
      nameMn: s.name.mn,
      nameEn: s.name.en,
      summaryMn: s.summary.mn,
      summaryEn: s.summary.en,
      descriptionMn: s.description.mn,
      descriptionEn: s.description.en,
      minutes: s.minutes,
      pauseMinutes: s.pause_minutes,
      priceMnt: s.price_mnt,
      staff: s.staff,
      stores: s.stores,
      sort: s.sort,
    });
  }
  const areaById = new Map(f.delivery.areas.map((a) => [a.id, a]));
  f.delivery.areas.forEach((a, sort) => {
    rows.areas.push({
      id: a.id,
      name: a.name,
      nameEn: a.name_en,
      type: a.type,
      feeMnt: a.fee_mnt,
      freeFromMnt: a.free_from_mnt ?? null,
      noteMn: a.note.mn,
      noteEn: a.note.en,
      eta: a.eta,
      aliases: a.aliases,
      cashOnDelivery: a.cod,
      storeSlug: a.store ?? null,
      sort,
    });
  });

  const promoRules = new Map<string, PromoRule>();
  for (const p of f.promoCodes) {
    promoRules.set(p.code, {
      code: p.code,
      kind: p.kind,
      value: p.value,
      minTotalMnt: p.min_total_mnt ?? null,
      firstOrderOnly: p.first_order_only ?? false,
      validFrom: ubDate(p.valid_from),
      // Valid through the last day, Ulaanbaatar time.
      validTo: new Date(ubDate(p.valid_to).getTime() + DAY - 1),
      maxUses: p.max_uses ?? null,
      used: p.used ?? 0,
    });
  }

  // ── Customers ──
  const personas = new Map(f.customers.customers.map((c) => [c.persona, c]));
  const addressFor = new Map<string, Fixtures["customers"]["customers"][number]["addresses"]>();
  for (const c of f.customers.customers) {
    addressFor.set(c.persona, c.addresses);
    const createdAt = ubAt(now, c.created_days_ago, "12:00");
    rows.customers.push({
      id: c.id,
      name: c.name,
      phone: c.phone,
      email: c.email,
      passwordHash: await hashPassword(f.customers.password, deterministicSalt(c.id)),
      marketingConsent: c.marketing_consent,
      loyaltyPoints: c.loyalty_points,
      preferredLocale: c.locale,
      isAdmin: c.is_admin ?? false,
      persona: c.persona,
      createdAt,
    });
    for (const a of c.addresses) {
      rows.addresses.push({
        customerId: c.id,
        label: a.label ?? null,
        areaId: a.area,
        khoroo: a.khoroo ?? null,
        building: a.building,
        door: a.door ?? null,
        note: a.note ?? null,
        isDefault: a.default ?? false,
      });
    }
    c.wishlist.forEach((sku, i) => {
      rows.wishlist.push({
        customerId: c.id,
        productId: productIdBySku.get(sku)!,
        createdAt: ubAt(now, Math.max(1, Math.min(c.created_days_ago, 30) - i * 3), "21:00"),
      });
    });
  }

  // ── Orders ──
  const promoUses = new Map<string, number>();
  const phonesWithOrders = new Set<string>();
  const ordered = [...f.orders.orders].sort((a, b) => placedAt(a, now).getTime() - placedAt(b, now).getTime());
  const orderIdByNumber = new Map(f.orders.orders.map((o, i) => [o.number, i + 1]));

  for (const o of ordered) {
    const id = orderIdByNumber.get(o.number)!;
    const placed = placedAt(o, now);
    const who = o.customer ? personas.get(o.customer)! : undefined;
    const contact = who
      ? { name: who.name, phone: who.phone ?? "", email: who.email ?? null }
      : { name: o.contact!.name, phone: o.contact!.phone, email: o.contact!.email ?? null };
    const area = areaById.get(o.area)!;

    let address: t.DeliveryAddress | null = null;
    if (area.type !== "pickup") {
      if (o.address)
        address = {
          khoroo: o.address.khoroo ?? null,
          building: o.address.building,
          door: o.address.door ?? null,
          note: o.address.note ?? null,
        };
      else {
        const saved = addressFor.get(o.customer!)!;
        const a = o.address_index !== undefined ? saved[o.address_index]! : saved.find((x) => x.default)!;
        address = { khoroo: a.khoroo ?? null, building: a.building, door: a.door ?? null, note: a.note ?? null };
      }
    }

    let subtotal = 0;
    let digitalOnly = true;
    for (const line of o.lines) {
      const hit = variantBySku.get(line.sku)!;
      const unitPrice = hit.v.priceMnt ?? hit.p.price_mnt;
      subtotal += unitPrice * line.qty;
      if (hit.p.category !== "belgiin-kart") digitalOnly = false;
      rows.orderLines.push({
        orderId: id,
        variantId: hit.id,
        productId: hit.productId,
        sku: line.sku,
        nameMn: hit.p.name.mn,
        nameEn: hit.p.name.en,
        optionsMn: variantLabel(hit.v, "mn"),
        optionsEn: variantLabel(hit.v, "en"),
        qty: line.qty,
        unitPrice,
      });
    }

    let discount = 0;
    let freeDelivery = false;
    if (o.promo) {
      // Seeded orders are history: the code was valid when they were placed, so only the
      // discount arithmetic is checked here, not today's validity window or use count.
      const rule = promoRules.get(o.promo)!;
      const asPlaced = { ...rule, validFrom: new Date(0), validTo: new Date(8.64e15), maxUses: null };
      const result = evaluatePromo(asPlaced, {
        code: o.promo,
        subtotalMnt: subtotal,
        now: placed,
        isFirstOrder: !phonesWithOrders.has(contact.phone),
      });
      if (!result.ok) throw new Error(`${o.number}: promo ${o.promo} refused at seed time (${result.reason})`);
      discount = result.discountMnt;
      freeDelivery = result.freeDelivery;
      promoUses.set(o.promo, (promoUses.get(o.promo) ?? 0) + 1);
    }
    phonesWithOrders.add(contact.phone);

    const goods = subtotal - discount;
    const deliveryFee = deliveryFeeFor(
      { type: area.type, feeMnt: area.fee_mnt, freeFromMnt: area.free_from_mnt ?? null },
      goods,
      { freeDelivery, digitalOnly },
    );
    const total = goods + deliveryFee;
    const eta = o.tracking
      ? ubIsoDate(new Date(ubMidnight(now) + o.tracking.eta_days_from_seed * DAY + 12 * HOUR))
      : null;
    const events = timeline(o, placed, now, eta, area);
    const lastAt = events.reduce((max, e) => Math.max(max, e.at), placed.getTime());

    rows.orders.push({
      id,
      number: o.number,
      customerId: who?.id ?? null,
      contactName: contact.name,
      contactPhone: contact.phone,
      contactEmail: contact.email,
      status: o.status,
      deliveryType: area.type === "pickup" ? "pickup" : "delivery",
      deliveryAreaId: o.area,
      deliveryAddress: address,
      deliveryFee,
      paymentMethod: o.payment,
      promoCode: o.promo ?? null,
      subtotal,
      discount,
      total,
      tracking: o.tracking
        ? { courierPhone: o.tracking.courier_phone, eta: eta!, ...(o.tracking.delayed ? { delayed: true } : {}) }
        : null,
      paymentDeadline: o.payment_deadline_hours ? new Date(placed.getTime() + o.payment_deadline_hours * HOUR) : null,
      locale: o.locale ?? who?.locale ?? "mn",
      note: null,
      placedAt: placed,
      updatedAt: new Date(lastAt),
    });
    for (const e of events)
      rows.events.push({ orderId: id, status: e.status, noteMn: e.mn, noteEn: e.en, at: new Date(e.at) });

    const paymentStatus = o.payment_status ?? paymentStatusFor(o.status, o.payment);
    const paidEvent = events.find((e) => e.status === "paid");
    rows.payments.push({
      orderId: id,
      method: o.payment,
      status: paymentStatus,
      reference: paymentReference(o.number, o.payment),
      amount: total,
      cardLast4: o.payment === "card" ? "4242" : null,
      receiptPath: null,
      failureReason: paymentStatus === "failed" ? "cancelled_before_payment" : null,
      meta: { provider: "mock", ...(paidEvent ? { paidAt: new Date(paidEvent.at).toISOString() } : {}) },
      createdAt: placed,
      updatedAt: new Date(lastAt),
    });
  }

  for (const [code, rule] of promoRules) {
    const fixture = f.promoCodes.find((p) => p.code === code)!;
    rows.promos.push({
      code,
      kind: rule.kind,
      value: rule.value,
      minTotalMnt: rule.minTotalMnt,
      firstOrderOnly: rule.firstOrderOnly,
      validFrom: rule.validFrom,
      validTo: rule.validTo,
      maxUses: rule.maxUses,
      used: fixture.used ?? promoUses.get(code) ?? 0,
      descriptionMn: fixture.description.mn,
      descriptionEn: fixture.description.en,
    });
  }

  return rows;
}

type OrderFixture = Fixtures["orders"]["orders"][number];

function placedAt(o: OrderFixture, now: Date): Date {
  return "hours_ago" in o.placed
    ? new Date(now.getTime() - o.placed.hours_ago * HOUR)
    : ubAt(now, o.placed.days_ago, o.placed.at);
}

function paymentStatusFor(
  status: OrderFixture["status"],
  method: OrderFixture["payment"],
): "pending" | "paid" | "failed" | "refunded" {
  if (status === "awaiting_payment") return "pending";
  if (status === "returned") return "refunded";
  if (status === "cancelled") return "failed";
  if (method === "cod") return status === "delivered" ? "paid" : "pending";
  return "paid";
}

function paymentReference(number: string, method: OrderFixture["payment"]): string {
  const digits = createHash("sha256").update(`pay:${number}`).digest("hex");
  if (method === "qpay")
    return `QPAY-${BigInt(`0x${digits.slice(0, 12)}`)
      .toString()
      .slice(0, 10)
      .padStart(10, "0")}`;
  if (method === "card") return `ch_${digits.slice(0, 16)}`;
  if (method === "transfer") return number;
  return `COD-${number}`;
}

const PAID_NOTE = {
  card: { mn: "Картаар төлөгдлөө (•••• 4242)", en: "Paid by card (•••• 4242)" },
  qpay: { mn: "QPay-ээр төлөгдлөө", en: "Paid with QPay" },
  transfer: { mn: "Банкны шилжүүлэг баталгаажлаа", en: "Bank transfer confirmed" },
  cod: { mn: "Хүргэлтийн үед бэлнээр төлөгдлөө", en: "Paid in cash on delivery" },
} as const;

type TimelineEvent = { status: string; at: number; mn: string; en: string };

/** The order's history, from placement to its current status, never later than `now`. */
function timeline(
  o: OrderFixture,
  placed: Date,
  now: Date,
  eta: string | null,
  area: { eta: string },
): TimelineEvent[] {
  const latest = now.getTime() - 5 * MINUTE;
  const events: TimelineEvent[] = [];
  const push = (status: string, at: number, note: { mn: string; en: string }) =>
    events.push({ status, at: Math.min(at, latest), mn: note.mn, en: note.en });
  const withEta = (text: string) => (eta ? text.replaceAll("{eta}", formatDate(ubDate(eta, "12:00"))) : text);
  const history = o.history_note ? { mn: withEta(o.history_note.mn), en: withEta(o.history_note.en) } : null;
  const start = placed.getTime();

  push("placed", start, { mn: "Захиалга хүлээн авлаа", en: "Order received" });
  if (o.payment === "transfer")
    push("awaiting_payment", start + MINUTE, {
      mn: "Банкны шилжүүлэг хүлээж байна. Гүйлгээний утгад захиалгын дугаараа бичнэ үү.",
      en: "Waiting for the bank transfer. Please use the order number as the payment reference.",
    });
  if (o.status === "awaiting_payment") return events;

  if (o.status === "cancelled") {
    const prepaid = o.payment === "card" || o.payment === "qpay";
    if (prepaid) push("paid", start + 2 * MINUTE, PAID_NOTE[o.payment]);
    push("cancelled", start + (prepaid ? 20 : 5) * HOUR, history ?? { mn: "Цуцлагдсан", en: "Cancelled" });
    if (o.payment_status === "refunded")
      push("refunded", start + (prepaid ? 22 : 6) * HOUR, {
        mn: "Төлбөрийг бүрэн буцаан олголоо",
        en: "Refunded in full",
      });
    return events;
  }

  let at = start;
  if (o.payment !== "cod") {
    at = start + (o.payment === "transfer" ? 3 * HOUR : 2 * MINUTE);
    push("paid", at, PAID_NOTE[o.payment]);
  }
  if (o.status === "paid") return events;

  at += 2 * HOUR;
  push("packing", at, { mn: "Бэлтгэж, савлаж байна", en: "Being prepared and packed" });
  if (o.status === "packing") return events;

  const shippedAt =
    o.tracking?.shipped_days_ago !== undefined
      ? ubAt(now, o.tracking.shipped_days_ago, "10:30").getTime()
      : ubAt(placed, -1, "10:30").getTime();
  const courier = o.tracking?.courier_phone ?? "99000090";
  const shippedNote = {
    mn: `Хүргэлтэд гарлаа. Хүргэгч: ${formatPhone(courier)}`,
    en: `Out for delivery. Courier: ${formatPhone(courier)}`,
  };
  push(
    "shipped",
    Math.max(shippedAt, at + HOUR),
    o.status === "shipped" && history
      ? { mn: `${shippedNote.mn}. ${history.mn}`, en: `${shippedNote.en}. ${history.en}` }
      : shippedNote,
  );
  if (o.status === "shipped") return events;

  const transitDays = area.eta === "same_day" ? 0 : Number(/^days:(\d)/.exec(area.eta)?.[1] ?? 1);
  const deliveredAt = shippedAt + transitDays * DAY + 5 * HOUR;
  push("delivered", deliveredAt, { mn: "Хүргэгдсэн", en: "Delivered" });
  if (o.payment === "cod") push("paid", deliveredAt + MINUTE, PAID_NOTE.cod);
  if (o.status === "delivered") return events;

  // returned
  push("returned", deliveredAt + 6 * DAY, history ?? { mn: "Буцаалт хүлээн авлаа", en: "Return received" });
  push("refunded", deliveredAt + 7 * DAY, { mn: "Төлбөрийг буцаан олголоо", en: "Refunded" });
  return events;
}

function insertStatements(db: Db, rows: Rows): Statement[] {
  const out: Statement[] = [];
  const add = <T>(table: Parameters<Db["insert"]>[0], items: T[]) => {
    for (const part of chunk(items)) out.push(db.insert(table).values(part as never) as unknown as Statement);
  };
  // Parents before children (foreign keys are enforced).
  add(t.categories, rows.categories);
  add(t.stores, rows.stores);
  add(t.staff, rows.staff);
  add(t.services, rows.services);
  add(t.deliveryAreas, rows.areas);
  add(t.promoCodes, rows.promos);
  add(t.products, rows.products);
  add(t.variants, rows.variants);
  add(t.storeStock, rows.storeStock);
  add(t.productImages, rows.images);
  add(t.reviews, rows.reviews);
  add(t.customers, rows.customers);
  add(t.addresses, rows.addresses);
  add(t.wishlistItems, rows.wishlist);
  add(t.orders, rows.orders);
  add(t.orderLines, rows.orderLines);
  add(t.payments, rows.payments);
  add(t.orderEvents, rows.events);
  return out;
}

function clearStatements(db: Db, options: { logs: boolean }): Statement[] {
  const tables = options.logs ? [...LOG_TABLES, ...DATA_TABLES] : [...DATA_TABLES];
  const out: Statement[] = tables.map((table) => db.delete(table) as unknown as Statement);
  // Restart AUTOINCREMENT counters of cleared tables, so a reset reproduces the same ids.
  const names = tables.map((table) => `'${getTableName(table)}'`).join(", ");
  out.push(db.run(sql.raw(`DELETE FROM sqlite_sequence WHERE name IN (${names})`)) as unknown as Statement);
  return out;
}

function summarize(rows: Rows): SeedResult {
  return {
    products: rows.products.length,
    variants: rows.variants.length,
    images: rows.images.length,
    reviews: rows.reviews.length,
    customers: rows.customers.length,
    orders: rows.orders.length,
  };
}

async function runBatch(db: Db, statements: Statement[]) {
  if (statements.length === 0) return;
  await db.batch(statements as [Statement, ...Statement[]]);
}

/** Seed an empty database (first start). */
export async function seedDatabase(options: { now: Date; db?: Db; fixtures?: Fixtures }): Promise<SeedResult> {
  const db = options.db ?? getDb();
  const rows = await buildSeedRows(options.fixtures ?? loadFixtures(), options.now);
  await runBatch(db, insertStatements(db, rows));
  return summarize(rows);
}

/** Restore the fixtures in one transaction; /lab settings survive, logs only if asked. */
export async function resetDatabase(options: { now: Date; db?: Db; clearLogs?: boolean }): Promise<SeedResult> {
  const db = options.db ?? getDb();
  const rows = await buildSeedRows(loadFixtures({ fresh: true }), options.now);
  await runBatch(db, [...clearStatements(db, { logs: options.clearLogs ?? false }), ...insertStatements(db, rows)]);
  return summarize(rows);
}

/** Empty the observation tables (/lab → Clear logs). */
export async function clearLogs(options: { db?: Db } = {}) {
  const db = options.db ?? getDb();
  const statements: Statement[] = LOG_TABLES.map((table) => db.delete(table) as unknown as Statement);
  await runBatch(db, statements);
}
