import { currentCustomer, issueSession, sessionCookie } from "@/lib/auth/session";
import { cartIdFromCookie } from "@/lib/cart/cart";
import { requestLocale } from "@/lib/cart/http";
import { ordersCookie } from "@/lib/checkout/access";
import { checkoutInput, placeOrder } from "@/lib/checkout/place-order";
import { formErrors, formOk } from "@/lib/http/form";
import { isSameOrigin } from "@/lib/http/request";

const FIELDS = [
  "name",
  "phone",
  "email",
  "password",
  "deliveryType",
  "areaId",
  "pickupId",
  "addressId",
  "khoroo",
  "building",
  "door",
  "note",
  "payment",
  "orderNote",
] as const;

/** POST /api/checkout — places the order; then the payment page (or the result, for cash). */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const data = await request.formData().catch(() => null);
  const raw: Record<string, unknown> = Object.fromEntries(FIELDS.map((f) => [f, data?.get(f) ?? ""]));
  raw.createAccount = data?.get("createAccount") === "on";
  if (!raw.deliveryType) raw.deliveryType = "delivery";
  if (!raw.payment) raw.payment = "qpay";
  const parsed = checkoutInput.safeParse(raw);
  if (!parsed.success) return formErrors(request, "/checkout", { form: "invalid" });

  const result = await placeOrder(parsed.data, {
    cartId: await cartIdFromCookie(),
    customer: await currentCustomer(),
    locale: await requestLocale(request),
    now: new Date(),
  });
  if (!result.ok) return formErrors(request, "/checkout", result.errors);

  const headers = new Headers();
  headers.append("Set-Cookie", await ordersCookie(request, result.number));
  if (result.newCustomer) {
    headers.append(
      "Set-Cookie",
      sessionCookie(request, await issueSession(result.newCustomer.id, result.newCustomer.passwordHash)),
    );
  }
  return formOk(request, result.next, headers);
}
