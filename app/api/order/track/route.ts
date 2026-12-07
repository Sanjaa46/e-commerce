import { z } from "zod";
import { orderByNumberAndPhone } from "@/lib/account/orders";
import { parsePhone } from "@/lib/auth/identity-fields";
import { requestLocale } from "@/lib/cart/http";
import { ORDER_NUMBER, ordersCookie } from "@/lib/checkout/access";
import { delay, formErrors, formOk, formRateLimited, zodFieldErrors } from "@/lib/http/form";
import { localeHref } from "@/lib/i18n/href";
import { clientAddress, LIMITS, recordMiss, retryAfter } from "@/lib/http/rate-limit";
import { isSameOrigin } from "@/lib/http/request";

/** `tal-10057`, `TAL 10057` or just `10057` → `TAL-10057`. */
function orderNumber(raw: string): string {
  const digits = /^(?:TAL[\s-]*)?(\d{4,8})$/i.exec(raw.trim());
  return digits ? `TAL-${digits[1]}` : raw.trim().toUpperCase();
}

const trackInput = z.object({
  number: z.string().trim().min(1, "required").transform(orderNumber).pipe(z.string().regex(ORDER_NUMBER, "invalid")),
  phone: z
    .string()
    .trim()
    .min(1, "required")
    .transform((value) => parsePhone(value) ?? "")
    .pipe(z.string().min(1, "invalid")),
});

/**
 * POST /api/order/track — order number + the phone it was placed with, as the
 * Voicollo order-status tool asks (docs/01 §6). A match lets this browser see the
 * order (the signed `tal_orders` cookie), so neither value travels in a URL.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const locale = await requestLocale(request);
  const back = localeHref("/order/track", locale);
  const data = await request.formData().catch(() => null);
  const parsed = trackInput.safeParse({
    number: String(data?.get("number") ?? ""),
    phone: String(data?.get("phone") ?? ""),
  });
  if (!parsed.success) return formErrors(request, back, zodFieldErrors(parsed.error));

  const address = clientAddress(request);
  const key = address === "unknown" ? null : `track:ip:${address}`;
  const wait = key ? retryAfter(key, LIMITS.trackByAddress) : 0;
  if (wait > 0) return formRateLimited(request, back, wait);
  const detail = await orderByNumberAndPhone(parsed.data.number, parsed.data.phone);
  if (!detail) {
    if (key) recordMiss(key, LIMITS.trackByAddress);
    await delay(400); // guessing phone numbers should be slow
    return formErrors(request, back, { form: "not_found" });
  }
  const headers = new Headers({ "Set-Cookie": await ordersCookie(request, detail.order.number) });
  return formOk(request, localeHref(`/order/track?number=${detail.order.number}`, locale), headers);
}
