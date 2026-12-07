import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/*
 * Contract: docs/03 §5 (webhooks from Voicollo) and §8 (the mock SMS gateway), through
 * the real route handlers against a seeded database.
 */
const dir = mkdtempSync(path.join(tmpdir(), "tal-hooks-"));
process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
const SECRET = "whsec_test_0123456789abcdef";
const SITE = "https://shop-test.example.mn";

const { closeDb, getDb } = await import("@/lib/db/client");
const { migrateDatabase } = await import("@/lib/db/bootstrap");
const { seedDatabase } = await import("@/lib/seed/seed");
const schema = await import("@/lib/db/schema");
const { LAB_SETTING, writeLabSetting } = await import("@/lib/lab/settings");
const { signWebhook, verifySignature, parseSignature } = await import("@/lib/voicollo/webhooks");
const { csatRating, handoffLink, orderMirror } = await import("@/lib/voicollo/webhook-data");
const hook = await import("@/app/api/voicollo/webhook/route");
const sms = await import("@/app/api/mock-sms/route");
const { eq } = await import("drizzle-orm");

const now = () => Math.floor(Date.now() / 1000);
let n = 0;
function envelope(type: string, data: Record<string, unknown>, id = `evt_${++n}`) {
  return JSON.stringify({ id, type, created_at: new Date().toISOString(), tenant_id: "ten_test", data });
}
function deliver(
  raw: string,
  init: { secret?: string; t?: number; header?: string | null; signal?: AbortSignal } = {},
) {
  const header = init.header !== undefined ? init.header : signWebhook(raw, init.secret ?? SECRET, init.t ?? now());
  return hook.POST(
    new Request(`${SITE}/api/voicollo/webhook`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(header ? { "x-voicollo-signature": header } : {}) },
      body: raw,
      signal: init.signal,
    }),
  );
}
const events = async () => getDb().select().from(schema.voicolloEvents).all();
const order = {
  id: "ord_1",
  number: "CB-10001",
  status: "new",
  payment_status: "unpaid",
  customer: { name: "Туршилт", phone: "99001111" },
  items: [{ name: "Говийн ноолууран цамц", qty: 1 }],
  total_mnt: 389000,
};

beforeAll(async () => {
  await migrateDatabase();
  await seedDatabase({ now: new Date("2026-12-05T06:00:00Z") });
});

afterAll(() => {
  closeDb();
  rmSync(dir, { recursive: true, force: true });
});

describe('X-Voicollo-Signature: t=<unix>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">', () => {
  const body = '{"id":"evt_x"}';
  it("valid, tampered, wrong secret, stale both ways, missing, malformed, unconfigured", () => {
    const t = now();
    const header = signWebhook(body, SECRET, t);
    expect(header).toMatch(/^t=\d+,v1=[0-9a-f]{64}$/);
    expect(verifySignature(header, body, SECRET, t).result).toBe("valid");
    expect(verifySignature(header, `${body} `, SECRET, t).result).toBe("invalid");
    expect(verifySignature(signWebhook(body, "other-secret-0123456789", t), body, SECRET, t).result).toBe("invalid");
    expect(verifySignature(signWebhook(body, SECRET, t - 301), body, SECRET, t)).toMatchObject({
      result: "stale",
      skew: 301,
    });
    expect(verifySignature(signWebhook(body, SECRET, t + 301), body, SECRET, t).result).toBe("stale");
    expect(verifySignature(signWebhook(body, SECRET, t - 300), body, SECRET, t).result).toBe("valid");
    expect(verifySignature(null, body, SECRET, t).result).toBe("missing");
    expect(verifySignature("v1=abc", body, SECRET, t).result).toBe("invalid");
    expect(verifySignature(header, body, null, t).result).toBe("unconfigured");
  });

  it("accepts any of several v1 values (a secret being rotated)", () => {
    const t = now();
    const good = signWebhook(body, SECRET, t).split(",")[1]!;
    const header = `t=${t},v1=${"0".repeat(64)},${good}`;
    expect(parseSignature(header)?.v1).toHaveLength(2);
    expect(verifySignature(header, body, SECRET, t).result).toBe("valid");
  });
});

describe("POST /api/voicollo/webhook", () => {
  it("refuses everything with 401 until a secret is set; the reason is stored", async () => {
    const res = await deliver(envelope("order.created", order));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Invalid signature", reason: "unconfigured" });
    process.env.VOICOLLO_WEBHOOK_SECRET = SECRET;
    expect((await deliver(envelope("order.created", order), { header: null })).status).toBe(401);
    expect((await deliver(envelope("order.created", order), { secret: "wrong-secret-0123456789" })).status).toBe(401);
    expect((await deliver(envelope("order.created", order), { t: now() - 600 })).status).toBe(401);
    expect((await events()).map((e) => [e.signature, e.responseStatus])).toEqual([
      ["unconfigured", 401],
      ["missing", 401],
      ["invalid", 401],
      ["stale", 401],
    ]);
    expect((await events())[3]!.signatureReason).toContain("300");
  });

  it("stores, answers 200 at once, then fills the orders mirror", async () => {
    const started = Date.now();
    const res = await deliver(envelope("order.created", order, "evt_order_1"));
    expect(Date.now() - started).toBeLessThan(2000);
    expect([res.status, await res.json()]).toEqual([200, { ok: true, duplicate: false }]);
    await vi.waitFor(async () => {
      const row = await getDb().select().from(schema.voicolloOrders).where(eq(schema.voicolloOrders.id, "ord_1")).get();
      expect(row).toMatchObject({
        number: "CB-10001",
        status: "new",
        paymentStatus: "unpaid",
        customerName: "Туршилт",
        totalMnt: 389000,
        items: "Говийн ноолууран цамц × 1",
        lastEvent: "order.created",
      });
    });
  });

  it("a repeated event id is acknowledged and ignored", async () => {
    const res = await deliver(envelope("order.created", { ...order, status: "should-not-apply" }, "evt_order_1"));
    expect(await res.json()).toEqual({ ok: true, duplicate: true });
    await new Promise((r) => setTimeout(r, 50));
    const row = await getDb().select().from(schema.voicolloOrders).where(eq(schema.voicolloOrders.id, "ord_1")).get();
    expect(row?.status).toBe("new");
    const repeats = (await events()).filter((e) => e.eventId === "evt_order_1");
    expect(repeats.map((e) => [e.duplicate, e.processedAt === null])).toEqual([
      [false, false],
      [true, true],
    ]);
  });

  it("order.paid and order.status_changed update the same mirrored order", async () => {
    await deliver(envelope("order.paid", { id: "ord_1", payment_status: "paid" }));
    await deliver(envelope("order.status_changed", { id: "ord_1", status: "shipped" }));
    await vi.waitFor(async () => {
      const row = await getDb().select().from(schema.voicolloOrders).where(eq(schema.voicolloOrders.id, "ord_1")).get();
      expect(row).toMatchObject({
        status: "shipped",
        paymentStatus: "paid",
        number: "CB-10001",
        lastEvent: "order.status_changed",
      });
    });
  });

  it("booking.created fills the bookings mirror; customer.updated links a site account by e-mail or phone", async () => {
    await deliver(
      envelope("booking.created", {
        id: "bkg_1",
        number: "BK-1001",
        service: { name: "Стилистийн зөвлөгөө" },
        staff: { name: "Уянга" },
        starts_at: "2026-12-10T11:00:00+08:00",
        status: "confirmed",
      }),
    );
    await deliver(envelope("customer.updated", { id: "cus_1", name: "Батболд", email: "BATBOLD@example.mn" }));
    await deliver(envelope("customer.updated", { id: "cus_2", name: "Сараа", phone: "9900 0023" }));
    await deliver(envelope("customer.updated", { id: "cus_3", name: "Хэн нэгэн", phone: "99009999" }));
    await vi.waitFor(async () => {
      const booking = await getDb()
        .select()
        .from(schema.voicolloBookings)
        .where(eq(schema.voicolloBookings.id, "bkg_1"))
        .get();
      expect(booking).toMatchObject({
        number: "BK-1001",
        service: "Стилистийн зөвлөгөө",
        staff: "Уянга",
        status: "confirmed",
      });
      const people = await getDb().select().from(schema.voicolloCustomers).all();
      expect(Object.fromEntries(people.map((p) => [p.id, p.siteCustomerId]))).toEqual({
        cus_1: "cust_01JE7Q9N0K2M6Y",
        cus_2: "cust_01JE7QA3T8B1XR",
        cus_3: null,
      });
    });
  });

  it("a signed request that is not an event envelope is 400", async () => {
    expect((await deliver('{"hello":"world"}')).status).toBe(400);
    expect((await deliver("not json")).status).toBe(400);
  });

  it("/lab failure injection: 500 is not taken in (the retry is); a 12 s wait outlasts Voicollo's 10 s", async () => {
    await writeLabSetting(LAB_SETTING.webhookInject, "500");
    const raw = envelope("order.created", { ...order, id: "ord_2", number: "CB-10002" }, "evt_retry");
    expect((await deliver(raw)).status).toBe(500);
    await writeLabSetting(LAB_SETTING.webhookInject, null);
    expect(await (await deliver(raw)).json()).toEqual({ ok: true, duplicate: false });
    await vi.waitFor(async () => {
      expect(
        await getDb().select().from(schema.voicolloOrders).where(eq(schema.voicolloOrders.id, "ord_2")).get(),
      ).toBeTruthy();
    });

    await writeLabSetting(LAB_SETTING.webhookInject, "timeout");
    try {
      const controller = new AbortController();
      const pending = deliver(envelope("message.received", { text: "Сайн уу" }), { signal: controller.signal });
      const first = await Promise.race([
        pending.then(() => "answered"),
        new Promise((r) => setTimeout(() => r("waiting"), 1000)),
      ]);
      expect(first).toBe("waiting");
      controller.abort();
      expect((await pending).status).toBe(200);
    } finally {
      await writeLabSetting(LAB_SETTING.webhookInject, null);
    }
    expect((await events()).filter((e) => e.injected).map((e) => [e.injected, e.responseStatus])).toEqual([
      ["500", 500],
      ["timeout", 200],
    ]);
  });

  it("refuses a body over 1 MB", async () => {
    const res = await hook.POST(
      new Request(`${SITE}/api/voicollo/webhook`, { method: "POST", body: "x".repeat(1024 * 1024 + 1) }),
    );
    expect(res.status).toBe(413);
  });

  it("reads ratings and handoff links defensively", () => {
    expect(csatRating({ rating: 5 })).toBe(5);
    expect(csatRating({ score: "4" })).toBe(4);
    expect(csatRating({})).toBeNull();
    expect(handoffLink({ url: "https://api.voicollo.example/app/c/1" })).toBe("https://api.voicollo.example/app/c/1");
    expect(handoffLink({ url: "javascript:alert(1)" })).toBeNull();
    expect(orderMirror({ id: "o", totals: { total: "1200.00" } }).totalMnt).toBe(1200);
  });
});

describe("GET /api/mock-sms?to=&text= with X-SMS-Key (docs/03 §8)", () => {
  const send = (query: string, key?: string) =>
    sms.GET(new Request(`${SITE}/api/mock-sms?${query}`, { headers: key ? { "x-sms-key": key } : {} }));

  it("401 without the right key, 400 without to and text; otherwise the text lands in the outbox", async () => {
    expect((await send("to=99001111&text=Hi")).status).toBe(401);
    process.env.SMS_KEY = "sms_test_key_0123456789";
    expect((await send("to=99001111&text=Hi")).status).toBe(401);
    expect((await send("to=99001111&text=Hi", "wrong")).status).toBe(401);
    expect((await send("to=99001111", process.env.SMS_KEY)).status).toBe(400);
    const text = "Таны CB-10001 захиалга илгээгдлээ.";
    const ok = await send(
      `to=${encodeURIComponent("+976 9900 1111")}&text=${encodeURIComponent(text)}`,
      process.env.SMS_KEY,
    );
    expect([ok.status, await ok.json()]).toEqual([200, { ok: true }]);
    const rows = await getDb()
      .select()
      .from(schema.smsOutbox)
      .where(eq(schema.smsOutbox.source, "voicollo_gateway"))
      .all();
    expect(rows.map((r) => [r.to, r.text, r.orderRef])).toEqual([["+97699001111", text, "CB-10001"]]);
    const log = await getDb().select().from(schema.inboundCalls).where(eq(schema.inboundCalls.channel, "sms")).all();
    expect(log.map((l) => l.auth)).toEqual(["unconfigured", "missing", "wrong", "ok", "ok"]);
    expect(JSON.stringify(log)).not.toContain(process.env.SMS_KEY);
  });
});
