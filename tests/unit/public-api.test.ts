import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/*
 * Contract: docs/03 §2.4, §3, §6.2 and §9 — the client for Voicollo's public API,
 * against a local stand-in that records every request.
 */
const dir = mkdtempSync(path.join(tmpdir(), "tal-api-"));
process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
const KEY = "cb_test_0123456789abcdef";

const { closeDb, getDb } = await import("@/lib/db/client");
const { migrateDatabase } = await import("@/lib/db/bootstrap");
const { seedDatabase } = await import("@/lib/seed/seed");
const schema = await import("@/lib/db/schema");
const api = await import("@/lib/voicollo/public-api");

type Seen = { method: string; url: string; headers: IncomingHttpHeaders; body: Record<string, unknown> };
const seen: Seen[] = [];
let server: Server;
let refuse = false;

beforeAll(async () => {
  await migrateDatabase();
  await seedDatabase({ now: new Date("2026-12-05T06:00:00Z") });
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      seen.push({ method: req.method!, url: req.url!, headers: req.headers, body });
      if (refuse) return res.writeHead(401, { "content-type": "application/json" }).end('{"error":"invalid_key"}');
      if (req.url === "/public-api/v1/products/bulk") {
        const items = body.items as { sku: string }[];
        const results = items.map((i) =>
          i.sku === "TAL-W-SW-001"
            ? { sku: i.sku, status: "error", error: { code: "price_invalid", message: "Үнэ буруу" } }
            : { sku: i.sku, status: "updated" },
        );
        return res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ results }));
      }
      res.writeHead(req.method === "POST" ? 201 : 200, { "content-type": "application/json" }).end('{"ok":true}');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDb();
  rmSync(dir, { recursive: true, force: true });
});

describe("configuration", () => {
  it("does not call out until the address and the key are set, and says which is missing", async () => {
    expect((await api.pushProducts()).calls[0]?.error).toBe("no_api_url");
    process.env.VOICOLLO_API_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    expect((await api.pushProducts()).calls[0]?.error).toBe("no_api_key");
    process.env.VOICOLLO_API_KEY = KEY;
    expect(seen).toHaveLength(0);
  });
});

describe("POST /public-api/v1/products/bulk (docs/03 §2.4)", () => {
  it("sends the whole catalog with a Bearer key and an Idempotency-Key; per-row results come back", async () => {
    const now = new Date("2026-12-05T10:00:00.123Z");
    const result = await api.pushProducts({ now });
    expect(result.items).toBe(70);
    expect(result.calls).toHaveLength(1);
    const req = seen.at(-1)!;
    expect([req.method, req.url]).toEqual(["POST", "/public-api/v1/products/bulk"]);
    expect(req.headers.authorization).toBe(`Bearer ${KEY}`);
    expect(req.headers["idempotency-key"]).toBe("tal-sync-2026-12-05T10:00:00Z-p1");
    expect(req.headers["content-type"]).toBe("application/json");
    const items = req.body.items as Record<string, unknown>[];
    expect(items).toHaveLength(70);
    expect(items.find((i) => i.sku === "TAL-W-SW-003")).toMatchObject({
      name: "Говийн ноолууран цамц",
      price_mnt: 389000,
      compare_at_price_mnt: 459000,
    });
    const rows = result.calls[0]!.rows;
    expect(rows).toHaveLength(70);
    expect(rows.find((r) => r.sku === "TAL-W-SW-001")).toEqual({
      sku: "TAL-W-SW-001",
      ok: false,
      code: "price_invalid",
      message: "Үнэ буруу",
    });
    expect(rows.filter((r) => r.ok)).toHaveLength(69);
  });

  it("splits into calls of at most 500 (here 30 to show it), one Idempotency-Key per part", async () => {
    const before = seen.length;
    const result = await api.pushProducts({ chunkSize: 30, now: new Date("2026-12-05T11:00:00Z") });
    expect(result.calls.map((c) => [c.idempotencyKey, c.items])).toEqual([
      ["tal-sync-2026-12-05T11:00:00Z-p1", 30],
      ["tal-sync-2026-12-05T11:00:00Z-p2", 30],
      ["tal-sync-2026-12-05T11:00:00Z-p3", 10],
    ]);
    expect(seen.length - before).toBe(3);
    expect(api.BULK_LIMIT).toBe(500);
    const clamped = await api.pushProducts({ chunkSize: 10_000 });
    expect(clamped.calls).toHaveLength(1);
  });

  it("a stock-only push sends sku and stock alone, and leaves out stock that is not counted", async () => {
    await api.pushProducts({ stockOnly: true, now: new Date("2026-12-05T12:00:00Z") });
    const req = seen.at(-1)!;
    expect(req.headers["idempotency-key"]).toBe("tal-stock-2026-12-05T12:00:00Z-p1");
    const items = req.body.items as Record<string, unknown>[];
    for (const item of items) {
      expect(Object.keys(item).sort()).toEqual(item.variants ? ["sku", "variants"] : ["sku", "stock"]);
      for (const v of (item.variants as Record<string, unknown>[] | undefined) ?? [])
        expect(Object.keys(v)).toEqual(["sku", "stock"]);
    }
    const gobi = items.find((i) => i.sku === "TAL-W-SW-003")!;
    expect(gobi.variants).toContainEqual({ sku: "TAL-W-SW-003-CAM-M", stock: 2 });
    for (const untracked of ["TAL-A-SC-001", "TAL-G-GC-001", "TAL-T-XX-001"])
      expect(items.some((i) => i.sku === untracked)).toBe(false);
  });

  it("a refused key comes back as a failed call, not an exception", async () => {
    refuse = true;
    try {
      const result = await api.pushProducts();
      expect(result.calls[0]).toMatchObject({ ok: false, status: 401, rows: [] });
    } finally {
      refuse = false;
    }
  });
});

describe("orders, customers and the FAQ", () => {
  it("PATCH /orders/{id} with the new status (docs/03 §3)", async () => {
    const result = await api.patchOrderStatus("ord_1", "shipped");
    expect(result.ok).toBe(true);
    expect(seen.at(-1)).toMatchObject({
      method: "PATCH",
      url: "/public-api/v1/orders/ord_1",
      body: { status: "shipped" },
    });
  });

  it("POST /customers with the site's id as external_id, so identity lands on the same customer (docs/03 §9)", async () => {
    const result = await api.createCustomer({
      id: "cust_01JE7Q9N0K2M6Y",
      name: "Батболд Ганбаатар",
      phone: "99000012",
      email: "batbold@example.mn",
      marketingConsent: true,
    });
    expect(result.status).toBe(201);
    expect(seen.at(-1)).toMatchObject({
      method: "POST",
      url: "/public-api/v1/customers",
      body: {
        external_id: "cust_01JE7Q9N0K2M6Y",
        name: "Батболд Ганбаатар",
        phone: "99000012",
        email: "batbold@example.mn",
        marketing_consent: true,
      },
    });
  });

  it("PUT /faq with the 40 help-centre answers, Mongolian first (docs/03 §6.2)", async () => {
    await api.putFaq();
    const req = seen.at(-1)!;
    expect([req.method, req.url]).toEqual(["PUT", "/public-api/v1/faq"]);
    const items = req.body.items as Record<string, unknown>[];
    expect(items).toHaveLength(40);
    expect(items[0]).toMatchObject({
      external_id: "faq-01",
      question: "Хүргэлт хэд хоног вэ?",
      translations: { en: { question: "How long does delivery take?" } },
    });
  });
});

describe("the log and the answers", () => {
  it("logs every call for /lab with the key masked — never the key itself", async () => {
    const rows = await getDb().select().from(schema.outboundCalls).all();
    expect(rows.every((r) => r.kind.startsWith("public_api."))).toBe(true);
    expect(rows.map((r) => r.error).slice(0, 2)).toEqual(["no_api_url", "no_api_key"]);
    expect(rows.some((r) => r.status === 401)).toBe(true);
    expect(JSON.stringify(rows)).not.toContain(KEY);
    expect(rows.find((r) => r.status === 200)?.requestHeaders).toContain("Bearer ••••cdef");
  });

  it("reads per-row results however the answer arranges them", () => {
    const sent = [{ sku: "A" }, { sku: "B" }];
    expect(api.readRows({ results: [{ index: 1, ok: false, errors: [{ code: "variant_sku_taken" }] }] }, sent)).toEqual(
      [{ sku: "B", ok: false, code: "variant_sku_taken", message: null }],
    );
    expect(api.readRows([{ sku: "A", status: "created" }], sent)).toEqual([
      { sku: "A", ok: true, code: null, message: null },
    ]);
    expect(api.readRows({ items: [{ sku: "A", code: "limit_reached" }] }, sent)[0]).toMatchObject({
      ok: false,
      code: "limit_reached",
    });
    expect(api.readRows("not json", sent)).toEqual([]);
  });
});

describe("the address as Voicollo shows it (D-070)", () => {
  it("takes the Public API's address with /public-api/v1 on the end and does not double it", async () => {
    const base = process.env.VOICOLLO_API_URL!;
    process.env.VOICOLLO_API_URL = `${base}/public-api/v1/`;
    try {
      const result = await api.patchOrderStatus("ord_2", "delivered");
      expect(result.ok).toBe(true);
      expect(seen.at(-1)).toMatchObject({ method: "PATCH", url: "/public-api/v1/orders/ord_2" });
    } finally {
      process.env.VOICOLLO_API_URL = base;
    }
  });
});
