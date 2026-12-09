import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  contract,
  findOperation,
  requestViolations,
  responseSchema,
  validate,
  type Violation,
} from "../helpers/openapi";

/*
 * Contract: Voicollo's own OpenAPI document (docs/voicollo-public-api.json, D-071), with
 * docs/03 §2.4, §3, §6.2 and §9 for what the site does with it. The stand-in answers the
 * way Voicollo's FastAPI does: every request is checked against the contract, a body with
 * a field the schema does not have is a 422 for the whole call, and bulk calls answer BulkOut.
 */
const dir = mkdtempSync(path.join(tmpdir(), "tal-api-"));
process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
const KEY = "cb_test_0123456789abcdef";
const ORDER = "5d0f6a52-3c1b-4e7a-9f20-1b2c3d4e5f60";
const DELIVERED = "5d0f6a52-3c1b-4e7a-9f20-1b2c3d4e5f61";

const { closeDb, getDb } = await import("@/lib/db/client");
const { migrateDatabase } = await import("@/lib/db/bootstrap");
const { seedDatabase } = await import("@/lib/seed/seed");
const schema = await import("@/lib/db/schema");
const api = await import("@/lib/voicollo/public-api");

type Seen = { method: string; url: string; headers: IncomingHttpHeaders; body: unknown; violations: Violation[] };
const seen: Seen[] = [];
/** Answers of the stand-in that the contract would not allow: there must be none. */
const standInFaults: string[] = [];
let refuse: { status: number; code: string; detail: string } | null = null;
let server: Server;
let base = "";

type Answer = { status: number; body: unknown; problem?: boolean };
const problem = (status: number, code: string, detail: string): Answer => ({
  status,
  body: { status, code, title: code.replace(/_/g, " "), detail },
  problem: true,
});

/** What Voicollo would answer to a request that fits the contract. */
function answer(route: string, params: Record<string, string>, body: Record<string, unknown>): Answer {
  if (route === "/public-api/v1/products/bulk" || route === "/public-api/v1/faq") {
    const items = body.items as Record<string, unknown>[];
    const results = items.map((item, index) => {
      const key = String(item.sku ?? item.question);
      return key === "TAL-W-SW-001"
        ? { index, key, action: "error", error_code: "price_invalid", error_params: { field: "price_mnt" } }
        : { index, key, action: "updated", error_code: null, error_params: null };
    });
    const count = (action: string) => results.filter((r) => r.action === action).length;
    return {
      status: 200,
      body: {
        created: count("created"),
        updated: count("updated"),
        unchanged: count("unchanged"),
        errors: count("error"),
        results,
      },
    };
  }
  if (route === "/public-api/v1/customers") {
    return {
      status: 201,
      body: {
        id: "0b6c1f7e-2a3d-4c5b-8e9f-a0b1c2d3e4f5",
        display_name: body.display_name ?? null,
        phone: body.phone ?? null,
        email: body.email ?? null,
        tags: body.tags ?? [],
        attributes: body.attributes ?? {},
        notes: body.notes ?? null,
        marketing_opt_out: false,
        first_seen_at: null,
        last_seen_at: null,
        created_at: "2026-12-09T01:00:00Z",
      },
    };
  }
  if (params.order_id === DELIVERED && body.status !== "delivered")
    return problem(409, "order_invalid_transition", "A delivered order cannot move to that status.");
  return {
    status: 200,
    body: {
      id: params.order_id,
      number: "CB-10001",
      status: body.status,
      channel: "web",
      customer_id: null,
      conversation_id: null,
      items: [],
      subtotal_mnt: 389000,
      delivery_fee_mnt: 0,
      discount_mnt: 0,
      total_mnt: 389000,
      delivery: {},
      payment: {},
      note: null,
      test: true,
      created_at: "2026-12-09T01:00:00Z",
      placed_at: "2026-12-09T01:00:00Z",
    },
  };
}

beforeAll(async () => {
  await migrateDatabase();
  await seedDatabase({ now: new Date("2026-12-05T06:00:00Z") });
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body: unknown = raw ? JSON.parse(raw) : null;
      const found = findOperation(req.method!, new URL(req.url!, "http://stand-in").pathname);
      const violations = found ? requestViolations(found, body) : [];
      seen.push({ method: req.method!, url: req.url!, headers: req.headers, body, violations });
      const reply = refuse
        ? problem(refuse.status, refuse.code, refuse.detail)
        : !found
          ? problem(404, "not_found", "No such operation.")
          : violations.length
            ? { status: 422, body: { detail: violations } }
            : answer(found.route, found.params, body as Record<string, unknown>);
      const shape = found && !reply.problem ? responseSchema(found, reply.status) : null;
      if (found && !reply.problem && !shape) standInFaults.push(`${found.route} has no ${reply.status} answer`);
      if (shape)
        for (const v of validate(shape, reply.body, [])) standInFaults.push(`${shape} ${v.loc.join(".")}: ${v.msg}`);
      const headers: Record<string, string> = {
        "content-type": reply.problem ? "application/problem+json" : "application/json",
      };
      if (reply.status === 429) headers["retry-after"] = "30";
      res.writeHead(reply.status, headers).end(JSON.stringify(reply.body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDb();
  rmSync(dir, { recursive: true, force: true });
});

const last = () => seen.at(-1)!;

describe("configuration", () => {
  it("does not call out until the address and the key are set, and says which is missing", async () => {
    expect((await api.pushProducts()).calls[0]?.error).toBe("no_api_url");
    process.env.VOICOLLO_API_URL = base;
    expect((await api.pushProducts()).calls[0]?.error).toBe("no_api_key");
    process.env.VOICOLLO_API_KEY = KEY;
    expect(seen).toHaveLength(0);
  });
});

describe("POST /public-api/v1/products/bulk (docs/03 §2.4)", () => {
  it("sends the whole catalog with a Bearer key and an Idempotency-Key, as ProductsBulkIn; BulkOut's counts and row errors come back", async () => {
    const now = new Date("2026-12-05T10:00:00.123Z");
    const result = await api.pushProducts({ now });
    expect(result.items).toBe(70);
    expect(result.calls).toHaveLength(1);
    const req = last();
    expect([req.method, req.url]).toEqual(["POST", "/public-api/v1/products/bulk"]);
    expect(req.violations).toEqual([]);
    expect(req.headers.authorization).toBe(`Bearer ${KEY}`);
    expect(req.headers["idempotency-key"]).toBe("tal-sync-2026-12-05T10:00:00Z-p1");
    expect(req.headers["content-type"]).toBe("application/json");
    const items = (req.body as { items: Record<string, unknown>[] }).items;
    expect(items).toHaveLength(70);
    expect(items.find((i) => i.sku === "TAL-W-SW-003")).toMatchObject({
      name: "Говийн ноолууран цамц",
      price_mnt: 389000,
      compare_at_price_mnt: 459000,
    });
    const call = result.calls[0]!;
    expect(call).toMatchObject({ ok: true, status: 200, reason: null });
    expect(call.totals).toEqual({ created: 0, updated: 69, unchanged: 0, errors: 1 });
    expect(call.rows).toHaveLength(70);
    expect(call.rows.find((r) => r.key === "TAL-W-SW-001")).toEqual({
      index: items.findIndex((i) => i.sku === "TAL-W-SW-001"),
      key: "TAL-W-SW-001",
      action: "error",
      code: "price_invalid",
      params: { field: "price_mnt" },
    });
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
    expect(seen.slice(before).flatMap((s) => s.violations)).toEqual([]);
    expect(api.BULK_LIMIT).toBe(500);
    expect(contract.components.schemas.ProductsBulkIn!.properties!.items!.maxItems).toBe(api.BULK_LIMIT);
    const clamped = await api.pushProducts({ chunkSize: 10_000 });
    expect(clamped.calls).toHaveLength(1);
  });

  it("a stock-only push sends sku and stock alone, and leaves out stock that is not counted", async () => {
    await api.pushProducts({ stockOnly: true, now: new Date("2026-12-05T12:00:00Z") });
    const req = last();
    expect(req.violations).toEqual([]);
    expect(req.headers["idempotency-key"]).toBe("tal-stock-2026-12-05T12:00:00Z-p1");
    const items = (req.body as { items: Record<string, unknown>[] }).items;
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

  it("a refused key is a failed call with Voicollo's reason, and the parts after it are not sent", async () => {
    refuse = { status: 401, code: "invalid_api_key", detail: "The key is revoked or expired." };
    try {
      const before = seen.length;
      const result = await api.pushProducts({ chunkSize: 30 });
      expect(seen.length - before).toBe(1);
      expect(result.calls).toHaveLength(1);
      expect(result.calls[0]).toMatchObject({
        ok: false,
        status: 401,
        reason: "invalid_api_key: The key is revoked or expired.",
        totals: null,
        rows: [],
      });
    } finally {
      refuse = null;
    }
  });

  it("429 says when to try again (Retry-After)", async () => {
    refuse = { status: 429, code: "rate_limited", detail: "Too many requests." };
    try {
      const result = await api.pushProducts({ chunkSize: 30 });
      expect(result.calls).toHaveLength(1);
      expect(result.calls[0]!.reason).toBe("rate_limited: Too many requests. (Retry-After 30)");
    } finally {
      refuse = null;
    }
  });
});

describe("PUT /public-api/v1/faq (docs/03 §6.2)", () => {
  it("PUT /faq with the 40 help-centre answers in Mongolian, then in English: question, answer and status, nothing else", async () => {
    const result = await api.putFaq({ now: new Date("2026-12-09T01:08:00Z") });
    const req = last();
    expect([req.method, req.url]).toEqual(["PUT", "/public-api/v1/faq"]);
    expect(req.violations).toEqual([]);
    expect(req.headers["idempotency-key"]).toBe("tal-faq-2026-12-09T01:08:00Z-p1");
    const items = (req.body as { items: Record<string, unknown>[] }).items;
    expect(items).toHaveLength(80);
    for (const item of items) expect(Object.keys(item).sort()).toEqual(["answer", "question", "status"]);
    expect(items[0]).toMatchObject({ question: "Хүргэлт хэд хоног вэ?", status: "approved" });
    expect(items[40]).toMatchObject({ question: "How long does delivery take?", status: "approved" });
    expect(new Set(items.map((i) => String(i.question).toLowerCase().replace(/\s+/g, ""))).size).toBe(80);
    expect(result.items).toBe(80);
    expect(result.calls[0]).toMatchObject({ ok: true, status: 200, reason: null });
    expect(result.calls[0]!.totals).toEqual({ created: 0, updated: 80, unchanged: 0, errors: 0 });
    expect(result.calls[0]!.rows[40]!.key).toBe("How long does delivery take?");
  });

  it("the old body is what Voicollo refused: a field FaqItemIn does not have makes the whole call a 422 (D-071)", async () => {
    const old = {
      external_id: "faq-01",
      topic: "khurgelt",
      question: "Хүргэлт хэд хоног вэ?",
      answer: "…",
      translations: { en: { question: "How long does delivery take?", answer: "…" } },
    };
    expect(validate("FaqBulkIn", { items: [old] }).map((v) => [v.loc.join("."), v.type])).toEqual([
      ["body.items.0.external_id", "extra_forbidden"],
      ["body.items.0.topic", "extra_forbidden"],
      ["body.items.0.translations", "extra_forbidden"],
    ]);
    const response = await fetch(`${base}/public-api/v1/faq`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ items: [old, old] }),
    });
    expect(response.status).toBe(422);
    expect(api.reasonOf(await response.json())).toBe("body.items.0.external_id: Extra inputs are not permitted (+5)");
  });
});

describe("orders and customers", () => {
  it("PATCH /orders/{id} with the new status, as OrderStatusIn (docs/03 §3)", async () => {
    const result = await api.patchOrderStatus(ORDER, "shipped");
    expect(result).toMatchObject({ ok: true, status: 200, reason: null });
    expect(last()).toMatchObject({
      method: "PATCH",
      url: `/public-api/v1/orders/${ORDER}`,
      body: { status: "shipped" },
      violations: [],
    });
  });

  it("offers exactly OrderStatusIn's statuses", () => {
    const status = contract.components.schemas.OrderStatusIn!.properties!.status!;
    expect([...api.VOICOLLO_ORDER_STATUSES]).toEqual(status.enum);
  });

  it("a move the flow does not allow is 409 with Voicollo's code; an id that is not a uuid is a 422 on the path", async () => {
    const refused = await api.patchOrderStatus(DELIVERED, "shipped");
    expect(refused).toMatchObject({
      ok: false,
      status: 409,
      reason: "order_invalid_transition: A delivered order cannot move to that status.",
    });
    const notUuid = await api.patchOrderStatus("ord_test_cb10001", "shipped");
    expect(notUuid).toMatchObject({ ok: false, status: 422, reason: "path.order_id: Input should be a valid UUID" });
    expect(last().violations).toHaveLength(1);
  });

  it("POST /customers with the site's id in attributes, as CustomerCreate allows (docs/03 §9, D-071)", async () => {
    const result = await api.createCustomer({
      id: "cust_01JE7Q9N0K2M6Y",
      name: "Батболд Ганбаатар",
      phone: "99000012",
      email: "batbold@example.mn",
      marketingConsent: true,
    });
    expect(result.status).toBe(201);
    expect(last()).toMatchObject({
      method: "POST",
      url: "/public-api/v1/customers",
      violations: [],
      body: {
        display_name: "Батболд Ганбаатар",
        phone: "99000012",
        email: "batbold@example.mn",
        tags: ["marketing-consent"],
        attributes: { external_id: "cust_01JE7Q9N0K2M6Y", marketing_consent: true },
      },
    });
    const declined = api.customerBody({ id: "cust_X", name: "Х", phone: null, email: null, marketingConsent: false });
    expect(declined).toMatchObject({ tags: [], attributes: { external_id: "cust_X", marketing_consent: false } });
    expect(validate("CustomerCreate", declined)).toEqual([]);
  });
});

describe("the log and the answers", () => {
  it("logs every call for /lab with the key masked — never the key itself — and Voicollo's reason with it", async () => {
    const rows = await getDb().select().from(schema.outboundCalls).all();
    expect(rows.every((r) => r.kind.startsWith("public_api."))).toBe(true);
    expect(rows.map((r) => r.error).slice(0, 2)).toEqual(["no_api_url", "no_api_key"]);
    expect(rows.some((r) => r.status === 401)).toBe(true);
    expect(JSON.stringify(rows)).not.toContain(KEY);
    expect(rows.find((r) => r.status === 200)?.requestHeaders).toContain("Bearer ••••cdef");
    expect(rows.find((r) => r.status === 422)?.note).toBe(
      "ord_test_cb10001 → shipped · path.order_id: Input should be a valid UUID",
    );
    expect(rows.find((r) => r.status === 409)?.note).toContain("order_invalid_transition");
  });

  it("reads BulkOut: the counts, and per row the key, action, error_code and error_params", () => {
    const sent = [{ sku: "A" }, { question: "Хэмжээ?" }];
    expect(
      api.readBulk(
        {
          created: 1,
          updated: 0,
          unchanged: 0,
          errors: 1,
          results: [
            { index: 0, key: "A", action: "created" },
            { index: 1, key: "Хэмжээ?", action: "error", error_code: "faq_import_row_question_too_long" },
          ],
        },
        sent,
      ),
    ).toEqual({
      totals: { created: 1, updated: 0, unchanged: 0, errors: 1 },
      rows: [
        { index: 0, key: "A", action: "created", code: null, params: null },
        { index: 1, key: "Хэмжээ?", action: "error", code: "faq_import_row_question_too_long", params: null },
      ],
    });
    expect(api.readBulk({ results: [{ index: 1, error_code: "variant_sku_taken" }] }, sent).rows).toEqual([
      { index: 1, key: "Хэмжээ?", action: "error", code: "variant_sku_taken", params: null },
    ]);
    expect(api.readBulk("not json", sent)).toEqual({ totals: null, rows: [] });
    expect(api.readBulk({ detail: [] }, sent)).toEqual({ totals: null, rows: [] });
  });

  it("says why Voicollo refused: FastAPI's first 422 mistake, or a problem's code and detail", () => {
    expect(
      api.reasonOf({
        detail: [
          { loc: ["body", "items", 0, "external_id"], msg: "Extra inputs are not permitted", type: "extra_forbidden" },
          { loc: ["body", "items", 0, "topic"], msg: "Extra inputs are not permitted", type: "extra_forbidden" },
        ],
      }),
    ).toBe("body.items.0.external_id: Extra inputs are not permitted (+1)");
    expect(
      api.reasonOf({ status: 403, code: "insufficient_scope", title: "Forbidden", detail: "Needs knowledge:write." }),
    ).toBe("insufficient_scope: Needs knowledge:write.");
    expect(api.reasonOf({ status: 404, title: "Not Found" })).toBe("Not Found");
    expect(api.reasonOf("Bad Gateway")).toBe("Bad Gateway");
    expect(api.reasonOf("<html><body>502</body></html>")).toBeNull();
    expect(api.reasonOf(null)).toBeNull();
  });

  it("every request the client sent fits the contract, but for the one id that is not a uuid", () => {
    const bad = seen.filter((s) => s.violations.length);
    expect(bad.map((s) => s.url)).toEqual(["/public-api/v1/faq", "/public-api/v1/orders/ord_test_cb10001"]);
    expect(bad[0]!.headers.authorization).toBeUndefined(); // the old FAQ body, sent by the test itself
  });

  it("the stand-in answers only what the contract allows", () => {
    expect(standInFaults).toEqual([]);
  });
});

describe("the address as Voicollo shows it (D-070)", () => {
  it("takes the Public API's address with /public-api/v1 on the end and does not double it", async () => {
    process.env.VOICOLLO_API_URL = `${base}/public-api/v1/`;
    try {
      const result = await api.patchOrderStatus(ORDER, "delivered");
      expect(result.ok).toBe(true);
      expect(last()).toMatchObject({ method: "PATCH", url: `/public-api/v1/orders/${ORDER}` });
    } finally {
      process.env.VOICOLLO_API_URL = base;
    }
  });
});
