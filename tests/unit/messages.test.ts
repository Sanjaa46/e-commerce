import { describe, expect, it } from "vitest";
import { ORDER_STATUSES, PAYMENT_METHODS } from "@/lib/db/schema";
import { loadFixtures } from "@/lib/fixtures/load";
import { buildSeedRows } from "@/lib/seed/seed";
import en from "../../messages/en.json";
import mn from "../../messages/mn.json";

/** Every leaf key, as `a.b.c`. */
function keys(value: unknown, prefix = ""): string[] {
  if (typeof value !== "object" || value === null) return [prefix];
  return Object.entries(value).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}

function has(messages: unknown, path: string): boolean {
  let node: unknown = messages;
  for (const part of path.split(".")) {
    if (typeof node !== "object" || node === null || !(part in node)) return false;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === "string";
}

describe("messages", () => {
  it("Mongolian and English have the same keys", () => {
    const m = new Set(keys(mn));
    const e = new Set(keys(en));
    expect([...m].filter((k) => !e.has(k))).toEqual([]);
    expect([...e].filter((k) => !m.has(k))).toEqual([]);
  });

  it("every order status, payment method and history event has a label in both languages", async () => {
    const rows = await buildSeedRows(loadFixtures(), new Date("2026-12-05T04:00:00Z"));
    const events = new Set(rows.events.map((e) => e.status));
    const paymentStatuses = new Set(rows.payments.map((p) => p.status));
    for (const messages of [mn, en]) {
      for (const s of ORDER_STATUSES) expect(has(messages, `order.status.${s}`), s).toBe(true);
      for (const m of PAYMENT_METHODS) expect(has(messages, `order.method.${m}`), m).toBe(true);
      for (const s of events) expect(has(messages, `order.event.${s}`), s).toBe(true);
      for (const s of paymentStatuses) expect(has(messages, `order.paymentStatus.${s}`), s).toBe(true);
    }
  });
});
