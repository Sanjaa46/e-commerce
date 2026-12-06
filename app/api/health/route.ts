import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { products } from "@/lib/db/schema";

/** Liveness for Docker and Caddy: the server answers and the database is readable. */
export async function GET() {
  try {
    const row = await getDb()
      .select({ n: sql<number>`count(*)` })
      .from(products)
      .get();
    return Response.json({ ok: true, products: row?.n ?? 0 }, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
