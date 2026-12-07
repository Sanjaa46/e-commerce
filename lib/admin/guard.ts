import "server-only";
import { hasLabAccess } from "@/lib/auth/lab-access";
import { isSameOrigin } from "@/lib/http/request";
import type { WebhookResult } from "@/lib/woo/webhooks";

/** Every /api/admin write: same origin (CSRF-safe) and the lab passcode, as /admin itself. */
export async function adminGuard(request: Request): Promise<Response | null> {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  if (!(await hasLabAccess())) return new Response("Unauthorized", { status: 401 });
  return null;
}

/** How the WooCommerce webhook fared, for the page to say: a status code or why it was not sent. */
export const hookOutcome = (w: WebhookResult) => (w.sent ? String(w.status) : (w.error ?? "failed"));
