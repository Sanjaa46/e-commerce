import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { parsePhone, normalizeEmail } from "@/lib/auth/identity-fields";
import { getDb } from "@/lib/db/client";
import { customers, voicolloBookings, voicolloCustomers, voicolloEvents, voicolloOrders } from "@/lib/db/schema";
import { LAB_SETTING, labSetting } from "@/lib/lab/settings";
import { bookingMirror, customerMirror, orderMirror } from "./webhook-data";

/*
 * Webhooks from Voicollo (docs/03 §5): `X-Voicollo-Signature: t=<unix seconds>,v1=<hex
 * HMAC-SHA256 of "<t>.<raw body>">`, fresh within 300 s. Every request is stored
 * first — with how its signature fared — and processed after the answer; a repeated
 * event id is acknowledged and ignored.
 */

export const WEBHOOK_TOLERANCE_SECONDS = 300;
export const WEBHOOK_EVENTS = [
  "conversation.created",
  "conversation.handoff",
  "conversation.resolved",
  "message.received",
  "message.sent",
  "order.created",
  "order.paid",
  "order.status_changed",
  "booking.created",
  "csat.submitted",
  "customer.updated",
] as const;

export const WEBHOOK_INJECTIONS = ["500", "timeout"] as const;
export type WebhookInjection = (typeof WEBHOOK_INJECTIONS)[number];
/** Voicollo gives up after 10 s; the injected wait outlasts it. */
export const INJECTED_WAIT_MS = 12_000;

export async function webhookSecret(): Promise<{ value: string | null; source: "lab" | "env" | "none" }> {
  const fromLab = await labSetting(LAB_SETTING.voicolloWebhookSecret);
  if (fromLab) return { value: fromLab, source: "lab" };
  const fromEnv = process.env.VOICOLLO_WEBHOOK_SECRET?.trim();
  return fromEnv ? { value: fromEnv, source: "env" } : { value: null, source: "none" };
}

export async function webhookInjection(): Promise<WebhookInjection | null> {
  const value = await labSetting(LAB_SETTING.webhookInject);
  return (WEBHOOK_INJECTIONS as readonly string[]).includes(value ?? "") ? (value as WebhookInjection) : null;
}

export function signWebhook(rawBody: string, secret: string, t: number): string {
  const v1 = createHmac("sha256", secret).update(`${t}.`).update(rawBody).digest("hex");
  return `t=${t},v1=${v1}`;
}

export type SignatureVerdict = {
  result: "valid" | "invalid" | "stale" | "missing" | "unconfigured";
  reason: string | null;
  skew: number | null;
};

/** `t=…,v1=…[,v1=…]` — several v1 values are allowed while a secret is being rotated. */
export function parseSignature(header: string | null): { t: number; v1: string[] } | null {
  if (!header) return null;
  let t: number | null = null;
  const v1: string[] = [];
  for (const part of header.split(",")) {
    const [key, value] = part.trim().split("=", 2) as [string, string | undefined];
    if (key === "t" && value && /^\d{1,12}$/.test(value)) t = Number(value);
    if (key === "v1" && value && /^[0-9a-f]{64}$/i.test(value)) v1.push(value.toLowerCase());
  }
  return t === null || v1.length === 0 ? null : { t, v1 };
}

export function verifySignature(
  header: string | null,
  rawBody: string,
  secret: string | null,
  nowSeconds = Math.floor(Date.now() / 1000),
): SignatureVerdict {
  if (!secret) return { result: "unconfigured", reason: "VOICOLLO_WEBHOOK_SECRET is not set", skew: null };
  if (!header) return { result: "missing", reason: "no X-Voicollo-Signature header", skew: null };
  const parsed = parseSignature(header);
  if (!parsed) return { result: "invalid", reason: "the header is not t=…,v1=…", skew: null };
  const skew = nowSeconds - parsed.t;
  const expected = createHmac("sha256", secret).update(`${parsed.t}.`).update(rawBody).digest("hex");
  const matches = parsed.v1.some((v) => timingSafeEqual(Buffer.from(expected), Buffer.from(v)));
  if (!matches) return { result: "invalid", reason: "the signature does not match the body", skew };
  if (Math.abs(skew) > WEBHOOK_TOLERANCE_SECONDS) {
    return { result: "stale", reason: `signed ${skew} s from now, more than ${WEBHOOK_TOLERANCE_SECONDS}`, skew };
  }
  return { result: "valid", reason: null, skew };
}

/** Whether an event with this id was already taken in (answered 200): a repeat to acknowledge and ignore. */
export async function seenBefore(eventId: string): Promise<boolean> {
  const row = await getDb()
    .select({ seq: voicolloEvents.seq })
    .from(voicolloEvents)
    .where(
      and(
        eq(voicolloEvents.eventId, eventId),
        eq(voicolloEvents.signature, "valid"),
        eq(voicolloEvents.responseStatus, 200),
        eq(voicolloEvents.duplicate, false),
      ),
    )
    .get();
  return Boolean(row);
}

type Envelope = { id: string; type: string; created_at: string; tenant_id?: string; data: Record<string, unknown> };

/** What the site does with each event (docs/03 §5); the rest are listed in the stream. */
export async function processEvent(seq: number): Promise<void> {
  const db = getDb();
  const event = await db.select().from(voicolloEvents).where(eq(voicolloEvents.seq, seq)).get();
  if (!event?.payload) return;
  const now = new Date();
  try {
    const envelope = JSON.parse(event.payload) as Envelope;
    const data = envelope.data ?? {};
    if (envelope.type.startsWith("order.")) {
      const order = orderMirror(data);
      if (order.id) {
        const existing = await db.select().from(voicolloOrders).where(eq(voicolloOrders.id, order.id)).get();
        const values = {
          number: order.number ?? existing?.number ?? null,
          status: order.status ?? existing?.status ?? null,
          paymentStatus:
            order.paymentStatus ?? (envelope.type === "order.paid" ? "paid" : (existing?.paymentStatus ?? null)),
          customerName: order.customerName ?? existing?.customerName ?? null,
          customerPhone: order.customerPhone ?? existing?.customerPhone ?? null,
          totalMnt: order.totalMnt ?? existing?.totalMnt ?? null,
          items: order.items ?? existing?.items ?? null,
          raw: JSON.stringify(data),
          lastEvent: envelope.type,
          updatedAt: now,
        };
        if (existing) await db.update(voicolloOrders).set(values).where(eq(voicolloOrders.id, order.id));
        else await db.insert(voicolloOrders).values({ id: order.id, ...values, createdAt: now });
      }
    } else if (envelope.type === "booking.created") {
      const { id, ...booking } = bookingMirror(data);
      if (id) {
        await db
          .insert(voicolloBookings)
          .values({ id, ...booking, raw: JSON.stringify(data), createdAt: now })
          .onConflictDoUpdate({ target: voicolloBookings.id, set: { ...booking, raw: JSON.stringify(data) } });
      }
    } else if (envelope.type === "customer.updated") {
      const person = customerMirror(data);
      if (person.id) {
        const email = person.email ? normalizeEmail(person.email) : null;
        const phone = person.phone ? parsePhone(person.phone) : null;
        const site =
          (email
            ? await db.select({ id: customers.id }).from(customers).where(eq(customers.email, email)).get()
            : undefined) ??
          (phone
            ? await db.select({ id: customers.id }).from(customers).where(eq(customers.phone, phone)).get()
            : undefined);
        const values = {
          siteCustomerId: site?.id ?? null,
          name: person.name,
          email,
          phone,
          raw: JSON.stringify(data),
          updatedAt: now,
        };
        await db
          .insert(voicolloCustomers)
          .values({ id: person.id, ...values })
          .onConflictDoUpdate({ target: voicolloCustomers.id, set: values });
      }
    }
    await db.update(voicolloEvents).set({ processedAt: now, processError: null }).where(eq(voicolloEvents.seq, seq));
  } catch (error) {
    await db
      .update(voicolloEvents)
      .set({ processedAt: now, processError: error instanceof Error ? error.message.slice(0, 300) : "failed" })
      .where(eq(voicolloEvents.seq, seq));
  }
}
