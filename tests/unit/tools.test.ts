import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/*
 * Contract: docs/03 §4 — the site's HTTP tools API, through the real route handlers
 * against a database seeded at 2026-12-05 14:00 (Ulaanbaatar), the moment the
 * documented TAL-10023 example describes.
 */
const dir = mkdtempSync(path.join(tmpdir(), "tal-tools-"));
process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
const TOKEN = "tools_test_token_0123456789";
const SITE = "https://shop-test.example.mn";
const BASE = `${SITE}/api/tools/v1`;

const { closeDb, getDb } = await import("@/lib/db/client");
const { migrateDatabase } = await import("@/lib/db/bootstrap");
const { seedDatabase } = await import("@/lib/seed/seed");
const schema = await import("@/lib/db/schema");
const orders = await import("@/app/api/tools/v1/orders/[number]/route");
const stock = await import("@/app/api/tools/v1/stock/[sku]/route");
const quote = await import("@/app/api/tools/v1/delivery-quote/route");
const size = await import("@/app/api/tools/v1/size-advice/route");
const storesTool = await import("@/app/api/tools/v1/stores/route");
const promo = await import("@/app/api/tools/v1/promo/validate/route");
const callback = await import("@/app/api/tools/v1/callback-requests/route");
const loyalty = await import("@/app/api/tools/v1/loyalty/[phone]/route");
const unknown = await import("@/app/api/tools/v1/[...rest]/route");

const auth = { authorization: `Bearer ${TOKEN}` };
const order = (n: string, init: RequestInit = { headers: auth }) =>
  orders.GET(new Request(`${BASE}/orders/${n}`, init), { params: Promise.resolve({ number: n }) });
const stockOf = (sku: string) =>
  stock.GET(new Request(`${BASE}/stock/${sku}`, { headers: auth }), { params: Promise.resolve({ sku }) });
const quoteFor = (query: string) => quote.GET(new Request(`${BASE}/delivery-quote?${query}`, { headers: auth }));
const sizeFor = (query: string) => size.GET(new Request(`${BASE}/size-advice?${query}`, { headers: auth }));
const post = (route: { POST: (r: Request) => Promise<Response> }, p: string, body: unknown) =>
  route.POST(
    new Request(`${BASE}${p}`, {
      method: "POST",
      headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
const pointsOf = (phone: string) =>
  loyalty.GET(new Request(`${BASE}/loyalty/${phone}`, { headers: auth }), { params: Promise.resolve({ phone }) });
const bytes = async (res: Response) => new TextEncoder().encode(await res.clone().text()).length;

beforeAll(async () => {
  await migrateDatabase();
  await seedDatabase({ now: new Date("2026-12-05T06:00:00Z") });
});

afterAll(() => {
  closeDb();
  rmSync(dir, { recursive: true, force: true });
});

describe("authorization: Bearer <TOOLS_TOKEN>", () => {
  it("401 until a token exists, without it and with a wrong one; then the tool answers", async () => {
    expect((await order("TAL-10023")).status).toBe(401);
    process.env.TOOLS_TOKEN = TOKEN;
    expect((await order("TAL-10023", {})).status).toBe(401);
    const wrong = await order("TAL-10023", { headers: { authorization: "Bearer nope" } });
    expect(wrong.status).toBe(401);
    expect(await wrong.json()).toEqual({ error: expect.stringContaining("Bearer") });
    expect((await order("TAL-10023")).status).toBe(200);
  });
});

describe("get_site_order_status — GET …/orders/{order_number}", () => {
  it("answers exactly as documented for TAL-10023, in Mongolian, as JSON", async () => {
    const res = await order("TAL-10023");
    expect(res.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(await res.json()).toEqual({
      order_number: "TAL-10023",
      status: "Илгээсэн",
      placed_at: "2026-11-28 14:12",
      items: [{ name: "Говийн ноолууран цамц", variant: "Тэмээн · M", qty: 1 }],
      delivery: { area: "Баянзүрх", eta: "2026-12-06", courier_phone: "9900 0090" },
      total_mnt: 389000,
    });
  });

  it("says only what a parcel slip says: no customer name, phone or address", async () => {
    const text = await (await order("TAL-10023")).text();
    for (const secret of ["Батболд", "99000012", "9900 0012", "13-р хороолол", "batbold@"])
      expect(text).not.toContain(secret);
  });

  it("accepts `10023` and `tal-10023`; an unknown number is 404, a malformed one 400", async () => {
    expect(((await (await order("10023")).json()) as { order_number: string }).order_number).toBe("TAL-10023");
    expect(((await (await order("tal-10023")).json()) as { order_number: string }).order_number).toBe("TAL-10023");
    const missing = await order("TAL-99999");
    expect(missing.status).toBe(404);
    expect(await missing.json()).toEqual({ error: "Захиалга олдсонгүй" });
    expect((await order("..%2Fadmin")).status).toBe(400);
  });

  it("failure switches: TAL-0000 404, TAL-ERROR 500, TAL-MOVED 302, TAL-HUGE over 32 KB", async () => {
    const notFound = await order("TAL-0000");
    expect([notFound.status, await notFound.json()]).toEqual([404, { error: "Захиалга олдсонгүй" }]);
    expect((await order("TAL-ERROR")).status).toBe(500);
    const moved = await order("TAL-MOVED");
    expect(moved.status).toBe(302);
    expect(moved.headers.get("location")).toBe(`${SITE}/order/track?number=TAL-MOVED`);
    const huge = await order("TAL-HUGE");
    expect(huge.status).toBe(200);
    expect(await bytes(huge)).toBeGreaterThanOrEqual(40 * 1024);
    expect((await huge.json()) as object).toHaveProperty("items");
  });

  it("TAL-SLOW has not answered after a second (it takes 6 s, past Voicollo's 5 s)", async () => {
    const controller = new AbortController();
    const pending = order("TAL-SLOW", { headers: auth, signal: controller.signal });
    const first = await Promise.race([
      pending.then(() => "answered"),
      new Promise((r) => setTimeout(() => r("waiting"), 1000)),
    ]);
    expect(first).toBe("waiting");
    controller.abort();
    expect((await pending).status).toBe(200);
  });
});

describe("the other tools", () => {
  it("get_store_stock: a variant per store; a product's variants; an unknown code is 404", async () => {
    const variant = (await (await stockOf("TAL-W-SW-003-CAM-M")).json()) as Record<string, unknown>;
    expect(variant).toMatchObject({
      sku: "TAL-W-SW-003-CAM-M",
      name: "Говийн ноолууран цамц",
      variant: "Тэмээн · M",
      online: 2,
    });
    expect(variant.stores).toEqual(
      expect.arrayContaining([expect.objectContaining({ store: expect.any(String), qty: expect.any(Number) })]),
    );
    const product = (await (await stockOf("TAL-W-SW-003")).json()) as { variants: { sku: string }[] };
    expect(product.variants.map((v) => v.sku)).toContain("TAL-W-SW-003-CAM-L");
    const card = (await (await stockOf("TAL-G-GC-001-50K")).json()) as { online: unknown };
    expect(card.online).toBe("тоолдоггүй");
    expect((await stockOf("TAL-NOPE-000")).status).toBe(404);
  });

  it("get_delivery_quote: names and aliases, the free-delivery line, the days, pickup addresses", async () => {
    const under = (await (await quoteFor("area=Баянзүрх&total_mnt=120000")).json()) as Record<string, unknown>;
    expect(under).toMatchObject({
      area: "Баянзүрх",
      type: "Дүүрэг",
      fee_mnt: 5000,
      free_from_mnt: 150000,
      fee_for_total_mnt: 5000,
      cash_on_delivery: true,
    });
    expect(under.earliest).toMatch(/^\d{4}-\d\d-\d\d$/);
    expect(
      ((await (await quoteFor("area=Баянзүрх&total_mnt=160000")).json()) as Record<string, unknown>).fee_for_total_mnt,
    ).toBe(0);
    expect(((await (await quoteFor("area=13-р хороолол")).json()) as Record<string, unknown>).area).toBe("Баянзүрх");
    expect(await (await quoteFor("area=Дархан&total_mnt=129000")).json()).toMatchObject({
      area: "Дархан-Уул",
      fee_for_total_mnt: 15000,
      cash_on_delivery: false,
    });
    expect(await (await quoteFor("area=ТАЛ Зайсан")).json()).toMatchObject({
      type: "Очиж авах",
      fee_mnt: 0,
      address: expect.stringContaining("Их Монгол гудамж 7"),
    });
    const lost = await quoteFor("area=Москва");
    expect(lost.status).toBe(404);
    expect(((await lost.json()) as { areas: string[] }).areas).toContain("Сүхбаатар");
    expect((await quoteFor("")).status).toBe(400);
  });

  it("get_size_advice: the playbook's 165 cm, 58 kg; tall and relaxed move up; out of range is 400", async () => {
    expect(await (await sizeFor("height_cm=165&weight_kg=58")).json()).toMatchObject({
      women: "M",
      men: "S",
      fit: "энгийн",
    });
    expect(await (await sizeFor("height_cm=165&weight_kg=58&fit=сул")).json()).toMatchObject({
      women: "L",
      men: "M",
      fit: "чөлөөтэй",
    });
    expect(await (await sizeFor("height_cm=180&weight_kg=58")).json()).toMatchObject({ women: "L", men: "M" });
    expect(await (await sizeFor("height_cm=165&weight_kg=58&fit=нарийн")).json()).toMatchObject({
      women: "M",
      men: "S",
      fit: "нарийн",
    });
    expect((await sizeFor("height_cm=40&weight_kg=58")).status).toBe(400);
  });

  it("get_stores: names, addresses, phones, hours and whether each is open", async () => {
    const body = (await (await storesTool.GET(new Request(`${BASE}/stores`, { headers: auth }))).json()) as {
      stores: Record<string, unknown>[];
    };
    expect(body.stores.length).toBeGreaterThan(0);
    for (const s of body.stores) {
      expect(s).toMatchObject({
        name: expect.any(String),
        address: expect.any(String),
        hours: expect.any(String),
        open_now: expect.any(Boolean),
      });
      expect(s.phone).toMatch(/^\d{4} \d{4}$/);
    }
  });

  it("check_promo_code: a discount, its conditions, and every refusal in Mongolian", async () => {
    const welcome = (await (
      await post(promo, "/promo/validate", { code: "welcome10", total_mnt: 350000 })
    ).json()) as Record<string, unknown>;
    expect(welcome).toMatchObject({
      code: "WELCOME10",
      valid: true,
      kind: "percent",
      discount_mnt: 35000,
      total_after_mnt: 315000,
    });
    expect(welcome.message).toContain("Зөвхөн анхны захиалгад");
    expect(await (await post(promo, "/promo/validate", { code: "TAL20", total_mnt: 150000 })).json()).toMatchObject({
      valid: false,
      reason: "min_total",
    });
    expect(await (await post(promo, "/promo/validate", { code: "WINTER2025" })).json()).toMatchObject({
      valid: false,
      reason: "expired",
      message: expect.stringContaining("2026.03.01"),
    });
    expect(await (await post(promo, "/promo/validate", { code: "LIMITED" })).json()).toMatchObject({
      valid: false,
      reason: "exhausted",
    });
    expect(await (await post(promo, "/promo/validate", { code: "NOPE" })).json()).toMatchObject({
      valid: false,
      reason: "not_found",
    });
    expect(await (await post(promo, "/promo/validate", { code: "FREESHIP", total_mnt: 90000 })).json()).toMatchObject({
      valid: true,
      free_delivery: true,
      discount_mnt: 0,
    });
  });

  it("request_callback: a ticket for a valid phone (JSON or form), 400 otherwise", async () => {
    const res = await post(callback, "/callback-requests", { name: "Туршилт", phone: "9900 1234", topic: "Хэмжээ" });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { ticket: string; message: string };
    expect(body.ticket).toMatch(/^CALL-\d{4}$/);
    expect(body.message).toContain("9900 1234");
    const form = await callback.POST(
      new Request(`${BASE}/callback-requests`, {
        method: "POST",
        headers: auth,
        body: new URLSearchParams({ name: "Б", phone: "99005678" }),
      }),
    );
    expect(form.status).toBe(201);
    expect((await post(callback, "/callback-requests", { name: "Туршилт", phone: "123" })).status).toBe(400);
    const stored = await getDb().select().from(schema.callbackRequests).all();
    expect(stored.map((r) => [r.phone, r.source])).toEqual([
      ["99001234", "voicollo_tool"],
      ["99005678", "voicollo_tool"],
    ]);
  });

  it("get_loyalty_points: by phone, with the points' value; unknown 404, malformed 400", async () => {
    expect(await (await pointsOf("99000012")).json()).toEqual({
      phone: "9900 0012",
      name: "Батболд",
      points: 2450,
      value_mnt: 24500,
      rule: expect.any(String),
    });
    expect((await pointsOf("99009999")).status).toBe(404);
    expect((await pointsOf("12")).status).toBe(400);
  });

  it("an unknown tool address is 404, and every answer but TAL-HUGE stays under 4 KB", async () => {
    const res = await unknown.GET(new Request(`${BASE}/weather`, { headers: auth }));
    expect([res.status, await res.json()]).toEqual([404, { error: "Ийм хэрэгсэл алга." }]);
    const answers = [
      await order("TAL-10023"),
      await stockOf("TAL-W-SW-003"),
      await quoteFor("area=Баянзүрх&total_mnt=1"),
      await sizeFor("height_cm=165&weight_kg=58"),
      await storesTool.GET(new Request(`${BASE}/stores`, { headers: auth })),
      await pointsOf("99000012"),
    ];
    for (const a of answers) expect(await bytes(a)).toBeLessThan(4096);
  });
});

describe("every call is logged for /lab/tool-calls", () => {
  it("with the tool, its parameters, status and duration — never the token", async () => {
    const rows = await getDb().select().from(schema.toolCalls).all();
    const tools = new Set(rows.map((r) => r.tool));
    for (const t of [
      "get_site_order_status",
      "get_store_stock",
      "get_delivery_quote",
      "get_size_advice",
      "get_stores",
      "check_promo_code",
      "request_callback",
      "get_loyalty_points",
      "unknown",
    ])
      expect(tools.has(t), t).toBe(true);
    expect(rows.find((r) => r.status === 302)?.responsePreview).toBe(`${SITE}/order/track?number=TAL-MOVED`);
    expect(new Set(rows.map((r) => r.auth))).toEqual(new Set(["unconfigured", "missing", "wrong", "ok"]));
    expect(JSON.stringify(rows)).not.toContain(TOKEN);
  });
});
