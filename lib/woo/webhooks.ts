import "server-only";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { feedCatalog } from "@/lib/feeds/catalog";
import { logOutbound, usableTarget } from "@/lib/lab/outbound";
import { LAB_SETTING, labSetting } from "@/lib/lab/settings";
import { siteUrl } from "@/lib/site";
import { wooProduct } from "./serialize";

/*
 * WooCommerce-style product webhooks to the address Voicollo shows on the source card
 * (docs/03 §2.3): X-WC-Webhook-Topic, a base64 HMAC-SHA256 of the raw body keyed with
 * the source's webhook secret, and the product as the API returns it. /lab can sign
 * one with a wrong secret, which Voicollo must refuse.
 */

export const WOO_TOPICS = ["product.created", "product.updated", "product.deleted"] as const;
export type WooTopic = (typeof WOO_TOPICS)[number];

export async function wooWebhookTarget(): Promise<{
  url: string | null;
  secret: string | null;
  source: "lab" | "env" | "none";
}> {
  const [labUrl, labSecret] = await Promise.all([
    labSetting(LAB_SETTING.wooWebhookUrl),
    labSetting(LAB_SETTING.wooWebhookSecret),
  ]);
  const url = labUrl ?? (process.env.WOO_WEBHOOK_URL?.trim() || null);
  const secret = labSecret ?? (process.env.WOO_WEBHOOK_SECRET?.trim() || null);
  return { url, secret, source: labUrl || labSecret ? "lab" : url || secret ? "env" : "none" };
}

/** base64 of HMAC-SHA256 of the raw body, as WooCommerce signs. */
export function wooSignature(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body, "utf8").digest("base64");
}

export type WebhookResult = { sent: boolean; status: number | null; error: string | null };

export async function sendProductWebhook(
  topic: WooTopic,
  productId: number,
  options: { wrongSecret?: boolean; cause: string },
): Promise<WebhookResult> {
  const target = await wooWebhookTarget();
  const note = `${topic} #${productId} · ${options.cause}`;
  if (!target.url || !target.secret || !usableTarget(target.url)) {
    const error = !target.url ? "no_url" : !target.secret ? "no_secret" : "bad_url";
    await logOutbound({ kind: "woo_webhook", method: "POST", url: target.url ?? "—", error, note });
    return { sent: false, status: null, error };
  }
  let payload: unknown = { id: productId };
  if (topic !== "product.deleted") {
    const product = (await feedCatalog()).find((p) => p.id === productId);
    if (!product) return { sent: false, status: null, error: "no_product" };
    payload = wooProduct(product);
  }
  const body = JSON.stringify(payload);
  const key = options.wrongSecret ? `wrong-${randomBytes(16).toString("hex")}` : target.secret;
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "user-agent": "WooCommerce/9.4 Hookshot (TAL test shop)",
    "x-wc-webhook-source": `${siteUrl()}/`,
    "x-wc-webhook-topic": topic,
    "x-wc-webhook-resource": "product",
    "x-wc-webhook-event": topic.split(".")[1]!,
    "x-wc-webhook-id": "1",
    "x-wc-webhook-delivery-id": randomUUID(),
    "x-wc-webhook-signature": wooSignature(body, key),
  };
  const started = performance.now();
  let status: number | null = null;
  let responseBody: string | null = null;
  let error: string | null = null;
  try {
    const response = await fetch(target.url, {
      method: "POST",
      headers,
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });
    status = response.status;
    responseBody = await response.text().catch(() => null);
  } catch (e) {
    error = e instanceof Error ? (e.name === "TimeoutError" ? "timeout" : e.message.slice(0, 200)) : "failed";
  }
  await logOutbound({
    kind: "woo_webhook",
    method: "POST",
    url: target.url,
    requestHeaders: headers,
    requestBody: body,
    status,
    durationMs: Math.round(performance.now() - started),
    responseBody,
    error,
    signature: options.wrongSecret ? "wrong_secret" : "signed",
    note,
  });
  return { sent: error === null, status, error };
}
