import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { asc, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/*
 * Seeds a throw-away database file and checks determinism, the scenario order
 * and that a reset restores the fixtures while keeping /lab settings.
 */
const dir = mkdtempSync(path.join(tmpdir(), "tal-seed-"));
process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;

const { closeDb, getDb } = await import("@/lib/db/client");
const { migrateDatabase } = await import("@/lib/db/bootstrap");
const { buildSeedRows, resetDatabase, seedDatabase } = await import("@/lib/seed/seed");
const { loadFixtures } = await import("@/lib/fixtures/load");
const schema = await import("@/lib/db/schema");
const { LAB_SETTING, labSetting, writeLabSetting } = await import("@/lib/lab/settings");

const NOW = new Date("2026-12-05T06:00:00Z"); // 14:00 in Ulaanbaatar

beforeAll(async () => {
  await migrateDatabase();
  await seedDatabase({ now: NOW });
});

afterAll(() => {
  closeDb();
  rmSync(dir, { recursive: true, force: true });
});

describe("seed", () => {
  it("is deterministic for the same moment", async () => {
    const f = loadFixtures();
    const a = await buildSeedRows(f, NOW);
    const b = await buildSeedRows(f, NOW);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("writes the whole shop", async () => {
    const db = getDb();
    const count = async (
      table:
        | typeof schema.products
        | typeof schema.variants
        | typeof schema.orders
        | typeof schema.customers
        | typeof schema.deliveryAreas,
    ) =>
      (await db
        .select({ n: sql<number>`count(*)` })
        .from(table)
        .get())!.n;
    expect(await count(schema.products)).toBe(70);
    expect(await count(schema.variants)).toBe(581);
    expect(await count(schema.orders)).toBe(28);
    expect(await count(schema.customers)).toBe(7);
    expect(await count(schema.deliveryAreas)).toBe(12);
  });

  it("resolves TAL-10023 like docs/03 §4's example", async () => {
    const db = getDb();
    const order = (await db.select().from(schema.orders).where(eq(schema.orders.number, "TAL-10023")).get())!;
    expect(order).toMatchObject({ status: "shipped", subtotal: 389000, discount: 0, deliveryFee: 0, total: 389000 });
    // seeded on 2026-12-05 → placed 7 days earlier at 14:12 UB, expected the next day
    expect(order.placedAt.toISOString()).toBe("2026-11-28T06:12:00.000Z");
    expect(order.tracking).toEqual({ courierPhone: "99000090", eta: "2026-12-06" });
    const lines = await db.select().from(schema.orderLines).where(eq(schema.orderLines.orderId, order.id));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({
      sku: "TAL-W-SW-003-CAM-M",
      nameMn: "Говийн ноолууран цамц",
      optionsMn: "Тэмээн · M",
      qty: 1,
    });
    const events = await db
      .select()
      .from(schema.orderEvents)
      .where(eq(schema.orderEvents.orderId, order.id))
      .orderBy(asc(schema.orderEvents.at));
    expect(events.map((e) => e.status)).toEqual(["placed", "paid", "packing", "shipped"]);
    expect(events.every((e) => e.at.getTime() <= NOW.getTime())).toBe(true);
  });

  it("applies promo rules and delivery fees from the shared table", async () => {
    const db = getDb();
    const byNumber = async (n: string) =>
      (await db.select().from(schema.orders).where(eq(schema.orders.number, n)).get())!;
    expect(await byNumber("TAL-10013")).toMatchObject({
      promoCode: "TAL20",
      subtotal: 289000,
      discount: 57800,
      total: 231200,
    });
    expect(await byNumber("TAL-10005")).toMatchObject({ subtotal: 137000, deliveryFee: 5000, total: 142000 });
    expect(await byNumber("TAL-10014")).toMatchObject({ deliveryFee: 20000, total: 327000 });
    expect(await byNumber("TAL-10017")).toMatchObject({ promoCode: "FREESHIP", deliveryFee: 0 });
    const overdue = await byNumber("TAL-10018");
    expect(overdue.status).toBe("awaiting_payment");
    expect(overdue.paymentDeadline!.getTime()).toBeLessThan(NOW.getTime());
  });

  it("stores scrypt hashes, never the password", async () => {
    const db = getDb();
    const batbold = (await db.select().from(schema.customers).where(eq(schema.customers.persona, "batbold")).get())!;
    expect(batbold.passwordHash).toMatch(/^scrypt\$/);
    expect(batbold.passwordHash).not.toContain("Tal-test-2026");
  });

  it("reset restores the fixtures and keeps /lab settings", async () => {
    const db = getDb();
    await writeLabSetting(LAB_SETTING.widgetCorner, "left");
    await db.update(schema.products).set({ priceMnt: 1 }).where(eq(schema.products.sku, "TAL-W-SW-003"));
    await db.delete(schema.orderEvents);
    await resetDatabase({ now: NOW });
    const govi = (await db.select().from(schema.products).where(eq(schema.products.sku, "TAL-W-SW-003")).get())!;
    expect(govi.priceMnt).toBe(389000);
    expect(
      (await db
        .select({ n: sql<number>`count(*)` })
        .from(schema.orderEvents)
        .get())!.n,
    ).toBeGreaterThan(28);
    expect(await labSetting(LAB_SETTING.widgetCorner)).toBe("left");
  });
});
