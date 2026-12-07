import "server-only";
import { secretMatches, siteSecret } from "@/lib/lab/site-secrets";

/*
 * The WooCommerce mock's HTTP Basic auth: the consumer key and secret made in /lab
 * (or WOO_CONSUMER_KEY / WOO_CONSUMER_SECRET). Read-only: nothing here writes.
 */

export type WooAuth = "ok" | "missing" | "wrong_key" | "wrong_secret" | "unconfigured";

export async function wooAuth(request: Request): Promise<WooAuth> {
  const [key, secret] = await Promise.all([siteSecret("wooKey"), siteSecret("wooSecret")]);
  if (!key.value || !secret.value) return "unconfigured";
  const header = request.headers.get("authorization") ?? "";
  const match = /^Basic\s+([A-Za-z0-9+/=]+)$/i.exec(header.trim());
  if (!match) return "missing";
  const decoded = Buffer.from(match[1]!, "base64").toString("utf8");
  const colon = decoded.indexOf(":");
  if (colon < 0) return "wrong_key";
  if (!secretMatches(decoded.slice(0, colon), key.value)) return "wrong_key";
  return secretMatches(decoded.slice(colon + 1), secret.value) ? "ok" : "wrong_secret";
}

/** WooCommerce's own error body: `{ code, message, data: { status } }`. */
export function wooError(status: number, code: string, message: string, extra: Record<string, unknown> = {}) {
  return Response.json(
    { code, message, data: { status, ...extra } },
    { status, headers: { "cache-control": "no-store" } },
  );
}

export function wooAuthError(auth: Exclude<WooAuth, "ok">): Response {
  switch (auth) {
    case "wrong_key":
      return wooError(401, "woocommerce_rest_authentication_error", "Consumer key is invalid.");
    case "wrong_secret":
      return wooError(401, "woocommerce_rest_authentication_error", "Consumer secret is invalid.");
    default:
      return wooError(401, "woocommerce_rest_cannot_view", "Sorry, you cannot list resources.");
  }
}
