import "server-only";
import { desc, eq, isNotNull, like, and } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { contextLogs, customers, outboundCalls, voicolloEvents } from "@/lib/db/schema";
import type { SiteAddress } from "@/lib/site";
import { widgetPlan, type WidgetPlan } from "@/lib/voicollo/config";
import { identitySecret } from "@/lib/voicollo/identity";
import { publicApi } from "@/lib/voicollo/public-api";
import { webhookSecret } from "@/lib/voicollo/webhooks";

/*
 * The status lights on /lab (docs/02 §10.10). The site cannot ask Voicollo how it
 * sees the shop, so each light is read from what the site itself has observed:
 * the bridge's reports, the public-API calls it made and the webhooks it received.
 */

export type Tone = "ok" | "warn" | "bad" | "idle";

export type Light =
  | {
      key: "address";
      tone: Tone;
      state: "tunnel" | "env" | "default" | "example" | "http" | "mismatch";
      source: SiteAddress["source"];
      site: string;
      opened: string | null;
    }
  | { key: "widget"; tone: Tone; state: "ready" | "timeout" | "waiting" | "off"; at: Date | null; reason?: string }
  | { key: "origin"; tone: Tone; state: "allowed" | "blocked" | "unknown" | "stub" | "off"; origin: string }
  | { key: "identity"; tone: Tone; state: "set" | "stub" | "missing" }
  | {
      key: "apiKey";
      tone: Tone;
      state: "ok" | "refused" | "failing" | "unused" | "missing";
      at: Date | null;
      status: number | null;
    }
  | { key: "webhookSecret"; tone: Tone; state: "set" | "missing" }
  | { key: "lastWebhook"; tone: Tone; state: "valid" | "invalid" | "none"; at: Date | null; type: string | null };

export type ContextSent = { cartValue: number; path: string; at: Date; widgetReady: boolean; identity: string | null };

function widgetLight(plan: WidgetPlan, last: { at: Date; widgetReady: boolean; reason: string } | undefined): Light {
  if (!plan.render) return { key: "widget", tone: "warn", state: "off", at: null, reason: plan.reason };
  if (!last) return { key: "widget", tone: "idle", state: "waiting", at: null };
  if (last.widgetReady) return { key: "widget", tone: "ok", state: "ready", at: last.at };
  if (last.reason === "timeout") return { key: "widget", tone: "bad", state: "timeout", at: last.at };
  return { key: "widget", tone: "idle", state: "waiting", at: last.at };
}

/**
 * Voicollo's widget starts only on an allowed origin, so a live widget that reported
 * ready proves the origin; one that timed out most likely is not allowed (or the key
 * is wrong). The stub has no origin check.
 */
function originLight(plan: WidgetPlan, widget: Light, origin: string): Light {
  if (!plan.render) return { key: "origin", tone: "idle", state: "off", origin };
  if (plan.mode === "stub") return { key: "origin", tone: "idle", state: "stub", origin };
  if (widget.key === "widget" && widget.state === "ready")
    return { key: "origin", tone: "ok", state: "allowed", origin };
  if (widget.key === "widget" && widget.state === "timeout")
    return { key: "origin", tone: "bad", state: "blocked", origin };
  return { key: "origin", tone: "idle", state: "unknown", origin };
}

const LOCAL_HOST = /^(?:localhost|127(?:\.\d{1,3}){3}|\[::1\]|0\.0\.0\.0)(?::\d+)?$/i;
/** .env.example's shop-test.example.mn and the names reserved for examples (RFC 2606). */
const EXAMPLE_HOST = /(?:^|\.)(?:example\.(?:mn|com|net|org)|example|test|invalid)(?::\d+)?$/i;

function hostOf(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * The address Voicollo is given — links, feeds, the sitemap and every value on /lab/setup.
 * Wrong when this page was opened at another public host (a stale SITE_URL behind a tunnel),
 * unusable when it is the localhost default, still .env.example's example, or plain http
 * (Voicollo's tools and WooCommerce source need https). Opening the console on the computer
 * itself (localhost) is not a mismatch.
 */
export function addressLight(site: SiteAddress, opened: string | null): Light {
  const base = { key: "address" as const, source: site.source, site: site.url, opened };
  const openedHost = hostOf(opened);
  if (openedHost && !LOCAL_HOST.test(openedHost) && openedHost !== hostOf(site.url))
    return { ...base, tone: "bad", state: "mismatch" };
  if (site.source === "default") return { ...base, tone: "warn", state: "default" };
  if (EXAMPLE_HOST.test(hostOf(site.url) ?? "")) return { ...base, tone: "warn", state: "example" };
  if (!site.url.startsWith("https://")) return { ...base, tone: "warn", state: "http" };
  return { ...base, tone: "ok", state: site.source };
}

export async function labStatus(
  site: SiteAddress,
  opened: string | null,
): Promise<{ lights: Light[]; context: ContextSent | null; identityName: string | null }> {
  const origin = new URL(site.url).origin;
  const db = getDb();
  const [plan, lastContext, api, secret, identity, lastApiCall, lastWebhook] = await Promise.all([
    widgetPlan(),
    db.select().from(contextLogs).orderBy(desc(contextLogs.id)).limit(1).get(),
    publicApi(),
    webhookSecret(),
    identitySecret(),
    db
      .select({ at: outboundCalls.at, status: outboundCalls.status, error: outboundCalls.error })
      .from(outboundCalls)
      .where(and(like(outboundCalls.kind, "public_api.%"), isNotNull(outboundCalls.status)))
      .orderBy(desc(outboundCalls.id))
      .limit(1)
      .get(),
    db
      .select({ at: voicolloEvents.receivedAt, type: voicolloEvents.type, signature: voicolloEvents.signature })
      .from(voicolloEvents)
      .orderBy(desc(voicolloEvents.seq))
      .limit(1)
      .get(),
  ]);

  const widget = widgetLight(plan, lastContext);
  const apiKey: Light = !api.key
    ? { key: "apiKey", tone: "warn", state: "missing", at: null, status: null }
    : !lastApiCall
      ? { key: "apiKey", tone: "idle", state: "unused", at: null, status: null }
      : lastApiCall.status! >= 200 && lastApiCall.status! < 300
        ? { key: "apiKey", tone: "ok", state: "ok", at: lastApiCall.at, status: lastApiCall.status }
        : lastApiCall.status === 401 || lastApiCall.status === 403
          ? { key: "apiKey", tone: "bad", state: "refused", at: lastApiCall.at, status: lastApiCall.status }
          : { key: "apiKey", tone: "warn", state: "failing", at: lastApiCall.at, status: lastApiCall.status };
  const identityLight: Light = identity.value
    ? { key: "identity", tone: "ok", state: "set" }
    : plan.render && plan.mode === "stub"
      ? { key: "identity", tone: "idle", state: "stub" }
      : { key: "identity", tone: "warn", state: "missing" };
  const lights: Light[] = [
    addressLight(site, opened),
    widget,
    originLight(plan, widget, origin),
    identityLight,
    apiKey,
    secret.value
      ? { key: "webhookSecret", tone: "ok", state: "set" }
      : { key: "webhookSecret", tone: "warn", state: "missing" },
    !lastWebhook
      ? { key: "lastWebhook", tone: "idle", state: "none", at: null, type: null }
      : {
          key: "lastWebhook",
          tone: lastWebhook.signature === "valid" ? "ok" : "bad",
          state: lastWebhook.signature === "valid" ? "valid" : "invalid",
          at: lastWebhook.at,
          type: lastWebhook.type,
        },
  ];

  let identityName: string | null = null;
  if (lastContext?.identity) {
    const who = await db
      .select({ name: customers.name })
      .from(customers)
      .where(eq(customers.id, lastContext.identity))
      .get();
    identityName = who?.name ?? lastContext.identity;
  }
  return {
    lights,
    identityName,
    context: lastContext
      ? {
          cartValue: lastContext.cartValue,
          path: lastContext.path,
          at: lastContext.at,
          widgetReady: lastContext.widgetReady,
          identity: lastContext.identity,
        }
      : null,
  };
}
