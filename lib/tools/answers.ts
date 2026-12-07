import "server-only";
import { asc, eq } from "drizzle-orm";
import { orderByNumber } from "@/lib/account/orders";
import { parsePhone } from "@/lib/auth/identity-fields";
import { getDb } from "@/lib/db/client";
import {
  callbackRequests,
  customers,
  deliveryAreas,
  products,
  promoCodes,
  stores,
  storeStock,
  variants,
} from "@/lib/db/schema";
import { deliveryWindow, matchArea } from "@/lib/delivery/quote";
import { loadFixtures } from "@/lib/fixtures/load";
import { formatDate, formatMnt, formatPhone, ubParts } from "@/lib/i18n/format";
import { evaluatePromo, normalizePromoCode } from "@/lib/pricing/promo";
import { hoursText, openState } from "@/lib/stores/hours";
import mn from "@/messages/mn.json";
import { fitOf, sizeFor } from "./size";

/*
 * The answers of the tools API (docs/03 §4): small JSON objects in Mongolian, with
 * only what the bot needs. The order status says what a parcel slip says: no name,
 * no address, no phone of the customer.
 */

export type Answer = { status: number; body: unknown };

const STATUS_LABEL = mn.order.status as Record<string, string>;
const AREA_TYPE: Record<string, string> = { district: "Дүүрэг", aimag: "Аймаг", soum: "Сум", pickup: "Очиж авах" };

/** `2026-11-28 14:12`, Ulaanbaatar time. */
function ubStamp(d: Date): string {
  const p = ubParts(d);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${two(p.month)}-${two(p.day)} ${two(p.hour)}:${two(p.minute)}`;
}

// ── get_site_order_status ─────────────────────────────────────────────────────

export async function orderStatusAnswer(number: string): Promise<Answer> {
  const detail = await orderByNumber(number);
  if (!detail) return { status: 404, body: { error: "Захиалга олдсонгүй" } };
  const { order, lines, area } = detail;
  // As docs/03 §4 shows it: { area, eta, courier_phone }; a pickup names the store instead.
  const delivery: Record<string, unknown> =
    order.deliveryType === "pickup" ? { type: "Очиж авах", store: area?.name ?? null } : { area: area?.name ?? null };
  if (order.tracking?.eta) delivery.eta = order.tracking.eta;
  if (order.tracking?.courierPhone) delivery.courier_phone = formatPhone(order.tracking.courierPhone);
  if (order.tracking?.delayed) delivery.delayed = true;
  return {
    status: 200,
    body: {
      order_number: order.number,
      status: STATUS_LABEL[order.status] ?? order.status,
      placed_at: ubStamp(order.placedAt),
      items: lines.map((l) => ({ name: l.nameMn, ...(l.optionsMn ? { variant: l.optionsMn } : {}), qty: l.qty })),
      delivery,
      total_mnt: order.total,
    },
  };
}

/** TAL-HUGE: an answer of about 40 KB, which Voicollo must cut at 32 KB. */
export function hugeOrderAnswer(): unknown {
  const items: { name: string; variant: string; qty: number }[] = [];
  const body = { order_number: "TAL-HUGE", status: "Илгээсэн", items, total_mnt: 0 };
  for (let n = 1; new TextEncoder().encode(JSON.stringify(body)).length < 40 * 1024; n++) {
    items.push({ name: `Хэт урт хариултын туршилтын бараа №${n}`, variant: "Тэмээн · M", qty: 1 });
  }
  return body;
}

// ── get_store_stock ───────────────────────────────────────────────────────────

export async function storeStockAnswer(sku: string): Promise<Answer> {
  const db = getDb();
  const code = sku.trim().toUpperCase();
  const storeRows = await db
    .select({ slug: stores.slug, name: stores.nameMn })
    .from(stores)
    .orderBy(asc(stores.sort))
    .all();
  const storeName = new Map(storeRows.map((s) => [s.slug, s.name]));
  const variant = await db
    .select({
      id: variants.id,
      sku: variants.sku,
      stock: variants.stock,
      productId: variants.productId,
      size: variants.size,
      color: variants.colorMn,
      amount: variants.amountLabel,
    })
    .from(variants)
    .where(eq(variants.sku, code))
    .get();
  const product = await db
    .select({ id: products.id, sku: products.sku, name: products.nameMn })
    .from(products)
    .where(variant ? eq(products.id, variant.productId) : eq(products.sku, code))
    .get();
  if (!product) return { status: 404, body: { error: "Ийм кодтой бараа олдсонгүй" } };
  const label = (v: { size: string | null; color: string | null; amount: string | null }) =>
    [v.color, v.size ?? v.amount].filter(Boolean).join(" · ") || null;
  const online = (stock: number | null) => (stock === null ? "тоолдоггүй" : stock);

  if (variant) {
    const rows = await db.select().from(storeStock).where(eq(storeStock.variantId, variant.id)).all();
    return {
      status: 200,
      body: {
        sku: variant.sku,
        name: product.name,
        variant: label(variant),
        online: online(variant.stock),
        stores: storeRows.map((s) => ({ store: s.name, qty: rows.find((r) => r.storeSlug === s.slug)?.qty ?? 0 })),
      },
    };
  }
  const own = await db
    .select({
      id: variants.id,
      sku: variants.sku,
      stock: variants.stock,
      size: variants.size,
      color: variants.colorMn,
      amount: variants.amountLabel,
    })
    .from(variants)
    .where(eq(variants.productId, product.id))
    .orderBy(asc(variants.sort), asc(variants.id))
    .all();
  const inStores = await db
    .select({ variantId: storeStock.variantId, storeSlug: storeStock.storeSlug, qty: storeStock.qty })
    .from(storeStock)
    .innerJoin(variants, eq(variants.id, storeStock.variantId))
    .where(eq(variants.productId, product.id))
    .all();
  return {
    status: 200,
    body: {
      sku: product.sku,
      name: product.name,
      variants: own.map((v) => {
        const here = inStores.filter((r) => r.variantId === v.id && r.qty > 0);
        return {
          sku: v.sku,
          variant: label(v),
          online: online(v.stock),
          stores: here.map((r) => `${storeName.get(r.storeSlug) ?? r.storeSlug}: ${r.qty}`),
        };
      }),
    },
  };
}

// ── get_delivery_quote ────────────────────────────────────────────────────────

export async function deliveryQuoteAnswer(area: string, totalMnt: number | null, now = new Date()): Promise<Answer> {
  const areas = await getDb().select().from(deliveryAreas).orderBy(asc(deliveryAreas.sort)).all();
  const match = matchArea(areas, area);
  if (!match) {
    return { status: 404, body: { error: "Ийм бүс олдсонгүй", areas: areas.map((a) => a.name) } };
  }
  const fixtures = loadFixtures();
  const rules = { days: fixtures.delivery.rules.days, sameDayCutoff: fixtures.delivery.rules.same_day_cutoff };
  const window = deliveryWindow(
    match,
    now,
    rules,
    fixtures.calendar.closed.map((c) => c.date),
  );
  const body: Record<string, unknown> = {
    area: match.name,
    type: AREA_TYPE[match.type] ?? match.type,
    fee_mnt: match.type === "pickup" ? 0 : match.feeMnt,
    free_from_mnt: match.freeFromMnt,
  };
  if (totalMnt !== null) {
    body.total_mnt = totalMnt;
    body.fee_for_total_mnt =
      match.type === "pickup" || (match.freeFromMnt !== null && totalMnt >= match.freeFromMnt) ? 0 : match.feeMnt;
  }
  body.delivery = match.noteMn;
  body.earliest = window.from;
  body.latest = window.to;
  body.cash_on_delivery = match.cashOnDelivery;
  if (match.storeSlug) {
    const store = await getDb().select().from(stores).where(eq(stores.slug, match.storeSlug)).get();
    if (store) body.address = store.addressMn;
  }
  return { status: 200, body };
}

// ── get_size_advice ───────────────────────────────────────────────────────────

export function sizeAdviceAnswer(heightCm: number, weightKg: number, fitText: string | null): Answer {
  const charts = loadFixtures().sizeCharts;
  const fit = fitOf(fitText, { relaxed: charts.advice.relaxed_words, slim: charts.advice.slim_words });
  const women = sizeFor(charts.women.rows, heightCm, weightKg, fit);
  const men = sizeFor(charts.men.rows, heightCm, weightKg, fit);
  const fitWord = { relaxed: "чөлөөтэй", slim: "нарийн", regular: "энгийн" }[fit];
  const notes = [`Эмэгтэй загварт ${women.size}, эрэгтэй загварт ${men.size} тохирно.`];
  if (fit === "relaxed") notes.push("Чөлөөтэй өмсөх тул нэг хэмжээ томыг санал болголоо.");
  if (women.atLargest && men.atLargest) notes.push("Хамгийн том хэмжээ: дэлгүүрт өмсөж үзэхийг зөвлөе.");
  return {
    status: 200,
    body: {
      height_cm: heightCm,
      weight_kg: weightKg,
      fit: fitWord,
      women: women.size,
      men: men.size,
      advice: notes.join(" "),
    },
  };
}

// ── get_stores ────────────────────────────────────────────────────────────────

export async function storesAnswer(now = new Date()): Promise<Answer> {
  const rows = await getDb().select().from(stores).orderBy(asc(stores.sort)).all();
  return {
    status: 200,
    body: {
      stores: rows.map((s) => {
        const state = openState(s.hours, s.closedDates, now);
        return {
          name: s.nameMn,
          address: s.addressMn,
          district: s.district,
          phone: formatPhone(s.phone),
          hours: hoursText(s.hours, "mn"),
          open_now: state.open,
          ...(state.open ? { closes_at: state.closesAt } : state.opensAt ? { opens_at: state.opensAt } : {}),
          pickup: s.isPickup,
        };
      }),
    },
  };
}

// ── check_promo_code ──────────────────────────────────────────────────────────

export async function promoAnswer(code: string, totalMnt: number | null, now = new Date()): Promise<Answer> {
  const normalized = normalizePromoCode(code);
  const rule = await getDb().select().from(promoCodes).where(eq(promoCodes.code, normalized)).get();
  const result = evaluatePromo(rule ?? undefined, { code, subtotalMnt: totalMnt ?? 0, now, isFirstOrder: null });
  if (!result.ok) {
    const message = {
      not_found: "Ийм хөнгөлөлтийн код олдсонгүй.",
      not_started: "Энэ код хараахан эхлээгүй байна.",
      expired: `Кодын хугацаа ${result.validTo ? formatDate(result.validTo) : ""}-нд дууссан.`,
      exhausted: "Кодын ашиглах хязгаар дууссан.",
      min_total: `Захиалгын дүн ${formatMnt(result.minTotalMnt ?? 0)}-өөс багагүй байх ёстой.`,
      first_order_only: "Энэ код зөвхөн анхны захиалгад хүчинтэй.",
    }[result.reason];
    return { status: 200, body: { code: result.code, valid: false, reason: result.reason, message } };
  }
  const what =
    result.kind === "percent"
      ? `${rule!.value}% хөнгөлөлт`
      : result.kind === "amount"
        ? `${formatMnt(rule!.value)} хөнгөлөлт`
        : "Хүргэлт үнэгүй";
  const body: Record<string, unknown> = {
    code: result.code,
    valid: true,
    kind: result.kind,
    discount_mnt: result.discountMnt,
    free_delivery: result.freeDelivery,
  };
  if (totalMnt !== null) body.total_after_mnt = totalMnt - result.discountMnt;
  const notes = [`${result.code}: ${what}.`];
  if (result.discountMnt > 0 && totalMnt !== null) notes.push(`${formatMnt(result.discountMnt)} хасагдана.`);
  if (result.conditions.includes("first_order_only")) notes.push("Зөвхөн анхны захиалгад хүчинтэй.");
  body.message = notes.join(" ");
  return { status: 200, body };
}

// ── request_callback ──────────────────────────────────────────────────────────

export async function callbackAnswer(name: string, phoneRaw: string, topic: string | null): Promise<Answer> {
  const phone = parsePhone(phoneRaw);
  if (!phone) return { status: 400, body: { error: "Утасны дугаар 8 оронтой байх ёстой." } };
  const db = getDb();
  const [row] = await db
    .insert(callbackRequests)
    .values({
      ticket: "pending",
      name: name.trim(),
      phone,
      topic: topic?.trim() || null,
      source: "voicollo_tool",
      createdAt: new Date(),
    })
    .returning({ id: callbackRequests.id });
  const ticket = `CALL-${1000 + row!.id}`;
  await db.update(callbackRequests).set({ ticket }).where(eq(callbackRequests.id, row!.id));
  return {
    status: 201,
    body: {
      ticket,
      message: `Хүсэлтийг хүлээн авлаа (${ticket}). Манай ажилтан ажлын цагаар 30 минутын дотор ${formatPhone(phone)} дугаар руу залгана.`,
    },
  };
}

// ── get_loyalty_points ────────────────────────────────────────────────────────

export async function loyaltyAnswer(phoneRaw: string): Promise<Answer> {
  const phone = parsePhone(phoneRaw);
  if (!phone) return { status: 400, body: { error: "Утасны дугаар 8 оронтой байх ёстой." } };
  const customer = await getDb()
    .select({ name: customers.name, points: customers.loyaltyPoints })
    .from(customers)
    .where(eq(customers.phone, phone))
    .get();
  if (!customer) return { status: 404, body: { error: "Энэ дугаараар гишүүн олдсонгүй." } };
  return {
    status: 200,
    body: {
      phone: formatPhone(phone),
      name: customer.name.split(/\s+/)[0],
      points: customer.points,
      value_mnt: customer.points * 10,
      rule: "1,000₮ тутамд 1 оноо; 1 оноо = 10₮; оноо 2 жил хүчинтэй.",
    },
  };
}
