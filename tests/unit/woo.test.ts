import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/*
 * Contract: docs/03 §2.3 — the WooCommerce-compatible API Voicollo's connector reads,
 * and the signed product webhooks the site sends. Route handlers run against a seeded
 * database; webhooks go to a real local HTTP receiver.
 */
const dir = mkdtempSync(path.join(tmpdir(), "tal-woo-"));
process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
const KEY = "ck_test_0123456789abcdef";
const SECRET = "cs_test_fedcba9876543210";
const HOOK_SECRET = "woo-webhook-secret-for-tests";
const SITE = "https://shop-test.example.mn";

const { closeDb, getDb } = await import("@/lib/db/client");
const { migrateDatabase } = await import("@/lib/db/bootstrap");
const { seedDatabase } = await import("@/lib/seed/seed");
const schema = await import("@/lib/db/schema");
const { sendProductWebhook } = await import("@/lib/woo/webhooks");
const { eq } = await import("drizzle-orm");
const list = await import("@/app/wp-json/wc/v3/products/route");
const one = await import("@/app/wp-json/wc/v3/products/[id]/route");
const variations = await import("@/app/wp-json/wc/v3/products/[id]/variations/route");
const unknown = await import("@/app/wp-json/[...path]/route");

const basic = (key: string, secret: string) => `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}`;
const auth = { authorization: basic(KEY, SECRET) };
const getList = (query: string, headers: Record<string, string> = auth) =>
  list.GET(new Request(`${SITE}/wp-json/wc/v3/products${query}`, { headers }));
const getVariations = (id: number, query = "?per_page=100&page=1") =>
  variations.GET(new Request(`${SITE}/wp-json/wc/v3/products/${id}/variations${query}`, { headers: auth }), {
    params: Promise.resolve({ id: String(id) }),
  });

type Received = { headers: IncomingHttpHeaders; body: string };
const received: Received[] = [];
let server: Server;
let hookUrl = "";

beforeAll(async () => {
  await migrateDatabase();
  await seedDatabase({ now: new Date("2026-12-05T06:00:00Z") });
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      received.push({ headers: req.headers, body });
      res.writeHead(200, { "content-type": "application/json" }).end('{"ok":true}');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  hookUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/woocommerce/7`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDb();
  rmSync(dir, { recursive: true, force: true });
});

describe("authentication (HTTP Basic, read-only keys)", () => {
  it("answers 401 in WooCommerce's shape until keys exist, without them, and with wrong ones", async () => {
    const unconfigured = await getList("?per_page=1");
    expect(unconfigured.status).toBe(401);
    expect(await unconfigured.json()).toEqual({
      code: "woocommerce_rest_cannot_view",
      message: "Sorry, you cannot list resources.",
      data: { status: 401 },
    });
    process.env.WOO_CONSUMER_KEY = KEY;
    process.env.WOO_CONSUMER_SECRET = SECRET;
    expect((await getList("?per_page=1", {})).status).toBe(401);
    const wrongKey = await getList("?per_page=1", { authorization: basic("ck_test_nope", SECRET) });
    expect(await wrongKey.json()).toMatchObject({
      code: "woocommerce_rest_authentication_error",
      message: "Consumer key is invalid.",
    });
    const wrongSecret = await getList("?per_page=1", { authorization: basic(KEY, "cs_test_nope") });
    expect(await wrongSecret.json()).toMatchObject({ message: "Consumer secret is invalid." });
    expect((await getList("?per_page=1")).status).toBe(200);
  });
});

describe("GET /wp-json/wc/v3/products", () => {
  it("pages as the connector asks: per_page=100&page=N&orderby=id&order=asc, with X-WP-Total(Pages)", async () => {
    const res = await getList("?per_page=100&page=1&orderby=id&order=asc");
    expect(res.headers.get("x-wp-total")).toBe("70");
    expect(res.headers.get("x-wp-totalpages")).toBe("1");
    const items = (await res.json()) as { id: number }[];
    expect(items.map((p) => p.id)).toEqual(Array.from({ length: 70 }, (_, i) => i + 1));
    const page3 = await getList("?per_page=30&page=3&orderby=id&order=asc");
    expect(page3.headers.get("x-wp-totalpages")).toBe("3");
    expect(((await page3.json()) as unknown[]).length).toBe(10);
    expect(await (await getList("?per_page=30&page=4&orderby=id&order=asc")).json()).toEqual([]);
    expect((await getList("?per_page=30&page=1&orderby=id&order=asc")).headers.get("link")).toContain('rel="next"');
  });

  it("refuses parameters out of range as WooCommerce does", async () => {
    const res = await getList("?per_page=101");
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      code: "rest_invalid_param",
      data: { status: 400, params: { per_page: expect.any(String) } },
    });
    expect((await getList("?page=0")).status).toBe(400);
    expect((await getList("?modified_after=yesterday")).status).toBe(400);
  });

  it("serves every documented field; the Gobi sweater is a variable product on sale", async () => {
    const items = (await (await getList("?per_page=100&orderby=id&order=asc")).json()) as Record<string, unknown>[];
    const fields = [
      "id",
      "name",
      "sku",
      "type",
      "status",
      "permalink",
      "description",
      "short_description",
      "price",
      "regular_price",
      "sale_price",
      "manage_stock",
      "stock_quantity",
      "stock_status",
      "categories",
      "images",
      "date_modified_gmt",
    ];
    for (const p of items) for (const f of fields) expect(p, `${p.sku}.${f}`).toHaveProperty(f);
    const gobi = items.find((p) => p.sku === "TAL-W-SW-003")!;
    expect(gobi).toMatchObject({
      id: 3,
      name: "Говийн ноолууран цамц",
      type: "variable",
      status: "publish",
      permalink: `${SITE}/product/goviin-noolooran-tsamts`,
      price: "389000",
      regular_price: "459000",
      sale_price: "389000",
      manage_stock: false,
      stock_quantity: null,
      stock_status: "instock",
      categories: [expect.objectContaining({ name: "Эмэгтэй > Цамц" })],
    });
    expect((gobi.images as { src: string }[])[0]!.src).toBe(`${SITE}/media/products/TAL-W-SW-003-1.jpg`);
    expect(gobi.date_modified_gmt).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/);
    expect(String(gobi.description)).toMatch(/^<p>100% монгол ноолуур/);
    const statuses = items.map((p) => p.status);
    expect(statuses.filter((s) => s === "publish")).toHaveLength(65);
    expect(statuses.filter((s) => s === "draft")).toHaveLength(2);
    expect(statuses.filter((s) => s === "private")).toHaveLength(3);
    const scarf = items.find((p) => p.sku === "TAL-A-SC-001")!;
    expect(scarf).toMatchObject({
      type: "simple",
      manage_stock: false,
      stock_quantity: null,
      stock_status: "instock",
      sale_price: "",
    });
    const coat = items.find((p) => p.permalink === `${SITE}/product/temeen-palto-nuudel`)!;
    expect(coat.stock_status).toBe("outofstock");
  });

  it("modified_after returns only what changed since (with or without a zone)", async () => {
    await getDb()
      .update(schema.products)
      .set({ updatedAt: new Date("2030-01-02T03:04:05Z") })
      .where(eq(schema.products.id, 5));
    for (const since of ["2029-12-31T00:00:00", "2029-12-31T00:00:00Z"]) {
      const items = (await (await getList(`?per_page=100&modified_after=${since}`)).json()) as { id: number }[];
      expect(items.map((p) => p.id)).toEqual([5]);
    }
  });

  it("one product, an unknown one, and an unknown route", async () => {
    const res = await one.GET(new Request(`${SITE}/wp-json/wc/v3/products/3`, { headers: auth }), {
      params: Promise.resolve({ id: "3" }),
    });
    expect(((await res.json()) as { sku: string }).sku).toBe("TAL-W-SW-003");
    const missing = await one.GET(new Request(`${SITE}/wp-json/wc/v3/products/999`, { headers: auth }), {
      params: Promise.resolve({ id: "999" }),
    });
    expect(missing.status).toBe(404);
    expect(await missing.json()).toMatchObject({ code: "woocommerce_rest_product_invalid_id" });
    const noRoute = await unknown.GET(new Request(`${SITE}/wp-json/wc/v3/orders`));
    expect(await noRoute.json()).toMatchObject({ code: "rest_no_route", data: { status: 404 } });
  });
});

describe("GET /wp-json/wc/v3/products/{id}/variations", () => {
  it("serves each variation with Хэмжээ and Өнгө attributes and its own stock", async () => {
    const res = await getVariations(3);
    const items = (await res.json()) as Record<string, unknown>[];
    expect(res.headers.get("x-wp-total")).toBe(String(items.length));
    for (const v of items)
      for (const f of [
        "id",
        "sku",
        "price",
        "regular_price",
        "manage_stock",
        "stock_quantity",
        "stock_status",
        "attributes",
      ])
        expect(v).toHaveProperty(f);
    expect(items.find((v) => v.sku === "TAL-W-SW-003-CAM-M")).toMatchObject({
      price: "389000",
      regular_price: "459000",
      manage_stock: true,
      stock_quantity: 2,
      stock_status: "instock",
      attributes: [
        { id: 0, name: "Хэмжээ", option: "M" },
        { id: 0, name: "Өнгө", option: "Тэмээн" },
      ],
    });
    expect(items.find((v) => v.sku === "TAL-W-SW-003-CAM-L")).toMatchObject({
      stock_quantity: 0,
      stock_status: "outofstock",
    });
  });

  it("a gift card's amounts are variations with their own prices; a simple product has none", async () => {
    const products = (await (await getList("?per_page=100")).json()) as { id: number; sku: string }[];
    const giftCard = products.find((p) => p.sku === "TAL-G-GC-001")!;
    const amounts = (await (await getVariations(giftCard.id)).json()) as {
      price: string;
      attributes: unknown[];
      manage_stock: boolean;
    }[];
    expect(amounts.map((v) => v.price)).toEqual(["50000", "100000", "200000", "500000"]);
    expect(amounts[0]!.attributes).toEqual([{ id: 0, name: "Хэмжээ", option: "50,000₮" }]);
    expect(amounts[0]!.manage_stock).toBe(false);
    const scarf = products.find((p) => p.sku === "TAL-A-SC-001")!;
    expect(await (await getVariations(scarf.id)).json()).toEqual([]);
  });
});

describe("outgoing product webhooks", () => {
  it("are logged as not configured until Voicollo's address and secret are set", async () => {
    expect(await sendProductWebhook("product.updated", 3, { cause: "test" })).toEqual({
      sent: false,
      status: null,
      error: "no_url",
    });
  });

  it("carry the topic, the source and a base64 HMAC-SHA256 of the raw body; the body is the product", async () => {
    process.env.WOO_WEBHOOK_URL = hookUrl;
    process.env.WOO_WEBHOOK_SECRET = HOOK_SECRET;
    const result = await sendProductWebhook("product.updated", 3, { cause: "test" });
    expect(result).toEqual({ sent: true, status: 200, error: null });
    const hook = received.at(-1)!;
    expect(hook.headers["x-wc-webhook-topic"]).toBe("product.updated");
    expect(hook.headers["x-wc-webhook-source"]).toBe(`${SITE}/`);
    expect(hook.headers["content-type"]).toBe("application/json");
    expect(hook.headers["x-wc-webhook-signature"]).toBe(
      createHmac("sha256", HOOK_SECRET).update(hook.body).digest("base64"),
    );
    const product = (await (
      await one.GET(new Request(`${SITE}/wp-json/wc/v3/products/3`, { headers: auth }), {
        params: Promise.resolve({ id: "3" }),
      })
    ).json()) as unknown;
    expect(JSON.parse(hook.body)).toEqual(product);
  });

  it("product.deleted carries the id; a wrong secret makes a signature Voicollo must refuse", async () => {
    await sendProductWebhook("product.deleted", 12, { cause: "test" });
    const deleted = received.at(-1)!;
    expect(deleted.headers["x-wc-webhook-topic"]).toBe("product.deleted");
    expect(JSON.parse(deleted.body)).toEqual({ id: 12 });
    await sendProductWebhook("product.updated", 3, { cause: "test", wrongSecret: true });
    const wrong = received.at(-1)!;
    expect(wrong.headers["x-wc-webhook-signature"]).not.toBe(
      createHmac("sha256", HOOK_SECRET).update(wrong.body).digest("base64"),
    );
  });

  it("every delivery and every API read is logged; credentials never are", async () => {
    const out = await getDb().select().from(schema.outboundCalls).all();
    expect(out.map((o) => [o.signature, o.status, o.error])).toEqual([
      [null, null, "no_url"],
      ["signed", 200, null],
      ["signed", 200, null],
      ["wrong_secret", 200, null],
    ]);
    const reads = await getDb().select().from(schema.inboundCalls).all();
    expect(reads.every((r) => r.channel === "woo")).toBe(true);
    expect(new Set(reads.map((r) => r.auth))).toEqual(
      new Set(["unconfigured", "missing", "wrong_key", "wrong_secret", "ok", null]),
    );
    const everything = JSON.stringify([out, reads]);
    for (const secret of [KEY, SECRET, HOOK_SECRET]) expect(everything).not.toContain(secret);
  });
});
