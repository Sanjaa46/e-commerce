import { eq } from "drizzle-orm";
import { cache } from "react";
import { getDb } from "@/lib/db/client";
import { labSettings } from "@/lib/db/schema";

/*
 * Settings changed from /lab, stored in the database. They override the
 * environment (docs/03 §10), survive a data reset and are read on the server
 * only; secrets are never sent to the browser.
 */
export const LAB_SETTING = {
  widgetMode: "widget.mode",
  widgetCorner: "widget.corner",
  voicolloApiUrl: "voicollo.api_url",
  /** Where the widget script is loaded from; not derived from the API address (D-070). */
  voicolloWidgetUrl: "voicollo.widget_url",
  voicolloWidgetKey: "voicollo.widget_key",
  voicolloIdentitySecret: "voicollo.identity_secret",
  /** Comma-separated test switches for the identity token (lib/voicollo/identity.ts). */
  identitySwitches: "voicollo.identity_switches",
  /** FEED_TOKEN made in /lab (lib/lab/site-secrets.ts). */
  feedToken: "secret.feed_token",
  /** How /feeds/products.json misbehaves on purpose ("" = it does not). */
  feedBreak: "feed.break",
  /** WooCommerce mock keys made in /lab, and where Voicollo wants product webhooks (docs/03 §2.3). */
  wooConsumerKey: "secret.woo_consumer_key",
  wooConsumerSecret: "secret.woo_consumer_secret",
  wooWebhookUrl: "woo.webhook_url",
  wooWebhookSecret: "woo.webhook_secret",
  /** TOOLS_TOKEN made in /lab: the bearer token Voicollo's HTTP tools send (docs/03 §4). */
  toolsToken: "secret.tools_token",
  /** VOICOLLO_WEBHOOK_SECRET pasted from Voicollo, and the failure /lab injects (docs/03 §5). */
  voicolloWebhookSecret: "voicollo.webhook_secret",
  webhookInject: "webhook.inject",
  /** SMS_KEY made in /lab for the mock SMS gateway (docs/03 §8). */
  smsKey: "secret.sms_key",
  /** VOICOLLO_API_KEY pasted from Voicollo, and whether signup also creates the customer there (docs/03 §9). */
  voicolloApiKey: "voicollo.api_key",
  signupCustomers: "voicollo.signup_customers",
  dataResetAt: "data.reset_at",
} as const;
export type LabSettingKey = (typeof LAB_SETTING)[keyof typeof LAB_SETTING];

export const readLabSettings = cache(async (): Promise<Map<string, string>> => {
  const rows = await getDb().select({ key: labSettings.key, value: labSettings.value }).from(labSettings);
  return new Map(rows.map((r) => [r.key, r.value]));
});

export async function labSetting(key: LabSettingKey): Promise<string | undefined> {
  const value = (await readLabSettings()).get(key);
  return value === undefined || value === "" ? undefined : value;
}

export async function writeLabSetting(key: LabSettingKey, value: string | null) {
  const db = getDb();
  if (value === null || value === "") {
    await db.delete(labSettings).where(eq(labSettings.key, key));
    return;
  }
  const now = new Date();
  await db
    .insert(labSettings)
    .values({ key, value, updatedAt: now })
    .onConflictDoUpdate({ target: labSettings.key, set: { value, updatedAt: now } });
}

/** "••••3f9a" — enough to recognise a secret without revealing it. */
export function maskSecret(value: string | undefined): string | null {
  if (!value) return null;
  return value.length <= 8 ? "••••" : `••••${value.slice(-4)}`;
}
