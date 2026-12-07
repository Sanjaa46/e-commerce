import "server-only";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { LAB_SETTING, labSetting, writeLabSetting, type LabSettingKey } from "./settings";

/*
 * Secrets the site makes and Voicollo is given (docs/03 §10): the private feed's
 * token, and later the tools token, the SMS key and the WooCommerce keys. /lab can
 * make a new one, shown once; otherwise only its last characters are ever shown.
 */
export const SITE_SECRETS = {
  feedToken: { setting: LAB_SETTING.feedToken, env: "FEED_TOKEN", prefix: "feed_" },
  wooKey: { setting: LAB_SETTING.wooConsumerKey, env: "WOO_CONSUMER_KEY", prefix: "ck_test_" },
  wooSecret: { setting: LAB_SETTING.wooConsumerSecret, env: "WOO_CONSUMER_SECRET", prefix: "cs_test_" },
  toolsToken: { setting: LAB_SETTING.toolsToken, env: "TOOLS_TOKEN", prefix: "tools_" },
  smsKey: { setting: LAB_SETTING.smsKey, env: "SMS_KEY", prefix: "sms_" },
} as const satisfies Record<string, { setting: LabSettingKey; env: string; prefix: string }>;
export type SiteSecretName = keyof typeof SITE_SECRETS;

export async function siteSecret(
  name: SiteSecretName,
): Promise<{ value: string | null; source: "lab" | "env" | "none" }> {
  const spec = SITE_SECRETS[name];
  const fromLab = await labSetting(spec.setting);
  if (fromLab) return { value: fromLab, source: "lab" };
  const fromEnv = process.env[spec.env]?.trim();
  return fromEnv ? { value: fromEnv, source: "env" } : { value: null, source: "none" };
}

export async function rotateSiteSecret(name: SiteSecretName): Promise<string> {
  const value = `${SITE_SECRETS[name].prefix}${randomBytes(24).toString("base64url")}`;
  await writeLabSetting(SITE_SECRETS[name].setting, value);
  return value;
}

/** Constant-time comparison; false when either side is missing. */
export function secretMatches(given: string | null | undefined, expected: string | null | undefined): boolean {
  if (!given || !expected) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
