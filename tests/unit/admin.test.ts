import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import ExcelJS from "exceljs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/*
 * The mock back office (docs/03 §2.1, §2.3, §2.5): product edits and their webhooks,
 * order cancellation giving stock back, and the export files.
 */
const dir = mkdtempSync(path.join(tmpdir(), "tal-admin-"));
process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;

const { closeDb, getDb } = await import("@/lib/db/client");
const { migrateDatabase } = await import("@/lib/db/bootstrap");
const { seedDatabase } = await import("@/lib/seed/seed");
const schema = await import("@/lib/db/schema");
const { eq, and } = await import("drizzle-orm");
const products = await import("@/lib/admin/products");
const orders = await import("@/lib/admin/orders");
const exports = await import("@/lib/admin/exports");
const { feedCatalog } = await import("@/lib/feeds/catalog");
const { TEMPLATE_COLUMNS } = await import("@/lib/feeds/formats");

const received: { headers: IncomingHttpHeaders; body: Record<string, unknown> }[] = [];
let server: Server;

beforeAll(async () => {
  await migrateDatabase();
  await seedDatabase({ now: new Date("2026-12-05T06:00:00Z") });
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      received.push({ headers: req.headers, body: JSON.parse(raw) });
      res.writeHead(200).end("ok");
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  process.env.WOO_WEBHOOK_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/woocommerce/1`;
  process.env.WOO_WEBHOOK_SECRET = "woo-admin-test-secret";
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDb();
  rmSync(dir, { recursive: true, force: true });
});

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [k, v] of Object.entries(fields)) data.set(k, v);
  return data;
};

describe("product edits", () => {
  it("refuses an old price that is not above the price", () => {
    const parsed = products.readProductForm(form({ price: "300000", compare_at: "300000", status: "active" }), []);
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.path).toEqual(["compare_at"]);
  });

  it("a save changes price, old price, status and stock; every path sees it; Voicollo hears product.updated", async () => {
    const gobi = (await products.productWithVariants(3))!;
    const m = gobi.variants.find((v) => v.sku === "TAL-W-SW-003-CAM-M")!;
    const fields: Record<string, string> = { price: "350000", compare_at: "", status: "active" };
    fields[`stock_${m.id}`] = "9";
    const parsed = products.readProductForm(
      form(fields),
      gobi.variants.map((v) => v.id),
    );
    expect(parsed.success).toBe(true);
    const result = await products.saveProduct(3, parsed.data!);
    expect(result?.webhook).toEqual({ sent: true, status: 200, error: null });
    const feed = (await feedCatalog()).find((p) => p.id === 3)!;
    expect([feed.priceMnt, feed.compareAtMnt]).toEqual([350000, null]);
    expect(feed.variants.find((v) => v.sku === "TAL-W-SW-003-CAM-M")?.stock).toBe(9);
    // Stock left blank keeps its value; the webhook carries the saved product.
    expect(feed.variants.find((v) => v.sku === "TAL-W-SW-003-CAM-L")?.stock).toBe(0);
    const hook = received.at(-1)!;
    expect(hook.headers["x-wc-webhook-topic"]).toBe("product.updated");
    expect(hook.body).toMatchObject({ id: 3, price: "350000", regular_price: "350000", sale_price: "" });
  });

  it("a copy is a new draft with -COPYn SKUs, its variants and pictures; Voicollo hears product.created", async () => {
    const first = await products.duplicateProduct(3);
    const second = await products.duplicateProduct(3);
    expect([first?.sku, second?.sku]).toEqual(["TAL-W-SW-003-COPY1", "TAL-W-SW-003-COPY2"]);
    const copy = (await products.productWithVariants(first!.id))!;
    expect(copy.product.status).toBe("draft");
    expect(copy.variants.map((v) => v.sku)).toContain("TAL-W-SW-003-COPY1-CAM-M");
    expect(copy.variants).toHaveLength((await products.productWithVariants(3))!.variants.length);
    const images = await getDb()
      .select()
      .from(schema.productImages)
      .where(eq(schema.productImages.productId, first!.id))
      .all();
    expect(images.length).toBeGreaterThan(0);
    expect(received.at(-2)).toMatchObject({
      headers: { "x-wc-webhook-topic": "product.created" },
      body: { id: first!.id, status: "draft" },
    });
  });

  it("deleting removes the product but keeps past orders' lines; Voicollo hears product.deleted { id }", async () => {
    const copy = await products.duplicateProduct(5);
    const gone = await products.deleteProduct(copy!.id);
    expect(gone?.sku).toBe(copy!.sku);
    expect(await products.productWithVariants(copy!.id)).toBeNull();
    expect(received.at(-1)).toMatchObject({
      headers: { "x-wc-webhook-topic": "product.deleted" },
      body: { id: copy!.id },
    });
    // A product with order history (not one the export's deliberate mistakes sit on): lines survive.
    const { gt } = await import("drizzle-orm");
    const line = await getDb().select().from(schema.orderLines).where(gt(schema.orderLines.productId, 4)).get();
    expect(line).toBeTruthy();
    await products.deleteProduct(line!.productId!);
    const kept = await getDb().select().from(schema.orderLines).where(eq(schema.orderLines.id, line!.id)).get();
    expect(kept).toMatchObject({ productId: null, variantId: null, sku: line!.sku, nameMn: line!.nameMn });
  });
});

describe("site orders", () => {
  it("cancelling an unpaid order gives its counted stock back, fails its waiting payment and texts the customer", async () => {
    const db = getDb();
    const order = await db.select().from(schema.orders).where(eq(schema.orders.status, "awaiting_payment")).get();
    expect(order).toBeTruthy();
    const lines = await db.select().from(schema.orderLines).where(eq(schema.orderLines.orderId, order!.id)).all();
    const tracked = [];
    for (const l of lines) {
      const v = l.variantId
        ? await db.select().from(schema.variants).where(eq(schema.variants.id, l.variantId)).get()
        : null;
      if (v && v.stock !== null) tracked.push({ id: v.id, before: v.stock, qty: l.qty });
    }
    const result = await orders.setOrderStatus(order!.number, "cancelled");
    expect(result?.previous).toBe("awaiting_payment");
    expect(result?.released).toBe(lines.filter((l) => l.variantId).reduce((n, l) => n + l.qty, 0));
    for (const t of tracked) {
      const v = await db.select().from(schema.variants).where(eq(schema.variants.id, t.id)).get();
      expect(v?.stock).toBe(t.before + t.qty);
    }
    const pending = await db
      .select()
      .from(schema.payments)
      .where(and(eq(schema.payments.orderId, order!.id), eq(schema.payments.status, "pending")))
      .all();
    expect(pending).toHaveLength(0);
    const sms = await db.select().from(schema.smsOutbox).where(eq(schema.smsOutbox.orderRef, order!.number)).all();
    expect(sms.at(-1)?.text).toContain("цуцлагдлаа");
    expect((await orders.setOrderStatus(order!.number, "cancelled"))?.released).toBe(0);
  });

  it("the sweep cancels only unpaid orders past their payment window", async () => {
    const db = getDb();
    const now = new Date();
    const waiting = await db.select().from(schema.orders).where(eq(schema.orders.status, "awaiting_payment")).all();
    expect(waiting.length).toBeGreaterThan(0);
    await db
      .update(schema.orders)
      .set({ paymentDeadline: new Date(now.getTime() + 3_600_000) })
      .where(eq(schema.orders.status, "awaiting_payment"));
    await db
      .update(schema.orders)
      .set({ paymentDeadline: new Date(now.getTime() - 60_000) })
      .where(eq(schema.orders.id, waiting[0]!.id));
    expect(await orders.cancelExpiredUnpaid(now)).toEqual([waiting[0]!.number]);
    expect(await orders.cancelExpiredUnpaid(now)).toEqual([]);
  });
});

describe("export files (docs/03 §2.1)", () => {
  const load = async (body: Uint8Array) => {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) as ArrayBuffer);
    return workbook.worksheets[0]!;
  };

  it("the with-errors file carries the four deliberate mistakes on their named rows, the rest intact", async () => {
    const sheet = await load((await exports.exportFile("tal-with-errors.xlsx")).body);
    const cell = (sku: string, column: (typeof TEMPLATE_COLUMNS)[number]) => {
      const row = sheet.getRows(2, sheet.actualRowCount - 1)!.find((r) => r.getCell(1).value === sku);
      return row?.getCell(TEMPLATE_COLUMNS.indexOf(column) + 1).value;
    };
    expect(cell("TAL-W-SW-001-CAM-S", "Үнэ")).toBeNull();
    // TAL-W-SW-002's row now carries TAL-W-SW-003's code.
    const rows = sheet.getRows(2, sheet.actualRowCount - 1)!;
    const foreign = rows.filter((r) => r.getCell(1).value === "TAL-W-SW-003-CAM-M").map((r) => r.getCell(2).value);
    expect(foreign.sort()).toEqual(["TAL-W-SW-002", "TAL-W-SW-003"]);
    expect(cell("TAL-W-SW-003-CAM-S", "Зураг")).toBe("http://192.168.1.20/media/products/TAL-W-SW-003-1.jpg");
    expect(String(cell("TAL-W-SW-004-WHT-S", "Ангилал")).split(" > ")).toHaveLength(6);
    expect(sheet.actualRowCount).toBe(1 + (await feedCatalog()).reduce((n, p) => n + p.variants.length, 0));
  });

  it("the stock-only file has «Код» and «Үлдэгдэл» for counted SKUs; the CSVs match the feed", async () => {
    const sheet = await load((await exports.exportFile("tal-stock-only.xlsx")).body);
    expect((sheet.getRow(1).values as unknown[]).slice(1)).toEqual(["Код", "Үлдэгдэл"]);
    const counted = (await feedCatalog()).flatMap((p) => p.variants).filter((v) => v.stock !== null).length;
    expect(sheet.actualRowCount).toBe(1 + counted);
    const csv = new TextDecoder().decode((await exports.exportFile("tal-catalog.csv")).body);
    const sheetCsv = new TextDecoder().decode((await exports.exportFile("tal-google-sheet.csv")).body);
    expect(csv.split("\r\n")[0]).toBe(TEMPLATE_COLUMNS.join(","));
    expect(sheetCsv).toBe(csv);
  });
});
