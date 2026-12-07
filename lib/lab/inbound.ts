import "server-only";
import { lt, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { inboundCalls } from "@/lib/db/schema";

/*
 * Every request Voicollo (or a tester) makes to the site's machine endpoints is logged
 * here for /lab (docs/03 §0: time, status, duration and, for signed requests, whether
 * the signature matched). Credentials are never stored, only how they fared.
 */

export type InboundChannel = "feed" | "woo" | "tools" | "webhook" | "sms" | "crawl";
export type InboundMeta = { auth?: string; signature?: string; note?: string };

const KEEP = 5000;

export async function logInbound(entry: {
  channel: InboundChannel;
  method: string;
  path: string;
  query: string | null;
  status: number;
  durationMs: number;
  userAgent: string | null;
  meta: InboundMeta;
}) {
  const db = getDb();
  const [row] = await db
    .insert(inboundCalls)
    .values({
      at: new Date(),
      channel: entry.channel,
      method: entry.method,
      path: entry.path,
      query: entry.query,
      status: entry.status,
      durationMs: entry.durationMs,
      auth: entry.meta.auth ?? null,
      signature: entry.meta.signature ?? null,
      userAgent: entry.userAgent,
      note: entry.meta.note ?? null,
    })
    .returning({ id: inboundCalls.id });
  if (row && row.id % 100 === 0) await db.delete(inboundCalls).where(lt(inboundCalls.id, sql`${row.id - KEEP}`));
}

/** Runs a machine endpoint and logs how it answered (a failure to log never fails the request). */
export async function logged(
  channel: InboundChannel,
  request: Request,
  handler: (meta: InboundMeta) => Promise<Response>,
): Promise<Response> {
  const started = performance.now();
  const meta: InboundMeta = {};
  let response: Response;
  try {
    response = await handler(meta);
  } catch (error) {
    meta.note = `error: ${error instanceof Error ? error.message.slice(0, 200) : "unknown"}`;
    response = Response.json({ error: "Internal error" }, { status: 500 });
  }
  const url = new URL(request.url);
  await logInbound({
    channel,
    method: request.method,
    path: url.pathname,
    query: url.search.slice(1, 500) || null,
    status: response.status,
    durationMs: Math.round(performance.now() - started),
    userAgent: request.headers.get("user-agent")?.slice(0, 200) ?? null,
    meta,
  }).catch(() => undefined);
  return response;
}
