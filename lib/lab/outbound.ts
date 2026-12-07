import "server-only";
import { lt, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { outboundCalls } from "@/lib/db/schema";

/*
 * Every request the site sends out (WooCommerce webhooks, the Voicollo public API) is
 * logged for /lab: what went, where, how it answered and how long it took (docs/03 §0).
 */

const KEEP = 2000;
const cut = (text: string | null | undefined, max: number) =>
  text == null ? null : text.length > max ? `${text.slice(0, max)}…` : text;

export async function logOutbound(entry: {
  kind: string;
  method: string;
  url: string;
  requestHeaders?: Record<string, string>;
  requestBody?: string | null;
  status?: number | null;
  durationMs?: number | null;
  responseBody?: string | null;
  error?: string | null;
  signature?: string | null;
  note?: string | null;
}) {
  const db = getDb();
  const [row] = await db
    .insert(outboundCalls)
    .values({
      at: new Date(),
      kind: entry.kind,
      method: entry.method,
      url: entry.url,
      requestHeaders: entry.requestHeaders ? JSON.stringify(entry.requestHeaders) : null,
      requestBody: cut(entry.requestBody, 8000),
      status: entry.status ?? null,
      durationMs: entry.durationMs ?? null,
      responseBody: cut(entry.responseBody, 4000),
      error: entry.error ?? null,
      signature: entry.signature ?? null,
      note: entry.note ?? null,
    })
    .returning({ id: outboundCalls.id });
  if (row && row.id % 100 === 0) await db.delete(outboundCalls).where(lt(outboundCalls.id, sql`${row.id - KEEP}`));
  return row?.id ?? null;
}

/** https://, or http:// on this machine (a local receiver in tests or development). */
export function usableTarget(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname));
  } catch {
    return false;
  }
}
