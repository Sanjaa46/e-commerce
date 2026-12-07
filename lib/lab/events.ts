import "server-only";
import { desc, ne } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { inboundCalls, outboundCalls, toolCalls, voicolloEvents } from "@/lib/db/schema";
import { eventRef } from "@/lib/voicollo/webhook-data";

/*
 * "Last events" on /lab (docs/02 §10.10): every request between the shop and Voicollo,
 * newest first, from the four logs — webhooks received, tool calls, other requests in
 * (feeds, WooCommerce, SMS) and requests out (public API, product webhooks). Each row
 * links to the page that shows it in full.
 */

export type LabEvent = {
  id: string;
  at: Date;
  direction: "in" | "out";
  /** "webhook", "tool", "feed", "woo", "sms", or an outbound kind such as "public_api.products". */
  kind: string;
  /** The event type, tool name or request line. */
  name: string;
  ref: string | null;
  status: number | null;
  durationMs: number | null;
  /** Webhooks: whether the signature matched. */
  signature: "valid" | "invalid" | "stale" | "missing" | "unconfigured" | null;
  error: string | null;
  href: string;
};

const IN_PAGE: Record<string, string> = { feed: "/lab/feeds", woo: "/lab/woo", sms: "/lab/outbox" };
const OUT_PAGE = (kind: string) => (kind.startsWith("public_api.") ? "/admin/sync" : "/lab/woo");

function payloadData(payload: string | null): Record<string, unknown> {
  try {
    return (JSON.parse(payload ?? "{}") as { data?: Record<string, unknown> }).data ?? {};
  } catch {
    return {};
  }
}

function firstParam(params: string | null): string | null {
  try {
    const value = Object.values(JSON.parse(params ?? "{}") as Record<string, unknown>).find(
      (v) => typeof v === "string" && v.trim(),
    );
    return typeof value === "string" ? value.slice(0, 40) : null;
  } catch {
    return null;
  }
}

function pathOf(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return url.slice(0, 80);
  }
}

export async function lastEvents(limit = 12): Promise<LabEvent[]> {
  const db = getDb();
  const [hooks, tools, ins, outs] = await Promise.all([
    db.select().from(voicolloEvents).orderBy(desc(voicolloEvents.seq)).limit(limit),
    db.select().from(toolCalls).orderBy(desc(toolCalls.id)).limit(limit),
    // The crawler has its own summary (a full read is hundreds of requests).
    db.select().from(inboundCalls).where(ne(inboundCalls.channel, "crawl")).orderBy(desc(inboundCalls.id)).limit(limit),
    db.select().from(outboundCalls).orderBy(desc(outboundCalls.id)).limit(limit),
  ]);
  const events: LabEvent[] = [
    ...hooks.map((e): LabEvent => ({
      id: `webhook-${e.seq}`,
      at: e.receivedAt,
      direction: "in",
      kind: "webhook",
      name: e.type ?? "?",
      ref: e.signature === "valid" ? eventRef(e.type, payloadData(e.payload)) : null,
      status: e.responseStatus,
      durationMs: null,
      signature: e.signature,
      error: e.processError,
      href: "/lab/webhooks",
    })),
    ...tools.map((c): LabEvent => ({
      id: `tool-${c.id}`,
      at: c.at,
      direction: "in",
      kind: "tool",
      name: c.tool,
      ref: firstParam(c.params),
      status: c.status,
      durationMs: c.durationMs,
      signature: null,
      error: null,
      href: "/lab/tool-calls",
    })),
    ...ins.map((c): LabEvent => ({
      id: `in-${c.id}`,
      at: c.at,
      direction: "in",
      kind: c.channel,
      name: `${c.method} ${c.path}`,
      ref: null,
      status: c.status,
      durationMs: c.durationMs,
      signature: null,
      error: null,
      href: IN_PAGE[c.channel] ?? "/lab",
    })),
    ...outs.map((c): LabEvent => ({
      id: `out-${c.id}`,
      at: c.at,
      direction: "out",
      kind: c.kind,
      name: `${c.method} ${pathOf(c.url)}`,
      ref: c.note ? c.note.slice(0, 60) : null,
      status: c.status,
      durationMs: c.durationMs,
      signature: null,
      error: c.error,
      href: OUT_PAGE(c.kind),
    })),
  ];
  return events.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, limit);
}
