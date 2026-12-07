import { lt, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { contextLogs } from "@/lib/db/schema";

/*
 * The storefront's bridge reports each setContext call here, so /lab can show
 * "Context sent: cart_value …". Public (it is called from every page) but tiny,
 * validated and capped at the last 500 rows.
 */
const body = z.object({
  cart_value: z.number().int().min(0).max(1_000_000_000),
  path: z.string().max(300),
  reason: z.enum(["load", "change", "timeout"]),
  widget_ready: z.boolean(),
  identity: z
    .string()
    .regex(/^cust_[0-9A-Z]{14}$/)
    .nullable()
    .optional(),
});

const KEEP = 500;

export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > 2048) return new Response(null, { status: 413 });
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }
  const parsed = body.safeParse(json);
  if (!parsed.success) return new Response(null, { status: 400 });
  const db = getDb();
  const [row] = await db
    .insert(contextLogs)
    .values({
      at: new Date(),
      cartValue: parsed.data.cart_value,
      path: parsed.data.path,
      reason: parsed.data.reason,
      widgetReady: parsed.data.widget_ready,
      identity: parsed.data.identity ?? null,
    })
    .returning({ id: contextLogs.id });
  if (row && row.id % 50 === 0) {
    await db.delete(contextLogs).where(lt(contextLogs.id, sql`${row.id - KEEP}`));
  }
  return new Response(null, { status: 204 });
}
