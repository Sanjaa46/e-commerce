import "server-only";
import { requestLocale } from "@/lib/cart/http";
import { findVisibleOrder } from "@/lib/checkout/access";
import type { Locale } from "@/lib/i18n/config";
import { localeHref } from "@/lib/i18n/href";
import { isSameOrigin } from "@/lib/http/request";
import { payState, type PayState } from "./cards";
import { latestPayment, type Order, type Payment } from "./mock";

/*
 * What every /api/pay/[number]/… handler starts with: a same-origin POST (CSRF-safe),
 * an order this visitor may see, its latest attempt, and where to send them next.
 */

export type PayContext = {
  order: Order;
  payment: Payment | undefined;
  state: PayState;
  locale: Locale;
  payPage: string;
  resultPage: string;
};

export async function payContext(
  request: Request,
  params: Promise<{ number: string }>,
  { write = true }: { write?: boolean } = {},
): Promise<PayContext | Response> {
  if (write && !isSameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const number = decodeURIComponent((await params).number);
  const order = await findVisibleOrder(number);
  if (!order) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  const payment = await latestPayment(order.id);
  const locale = await requestLocale(request);
  return {
    order,
    payment,
    state: payState(order, payment),
    locale,
    payPage: localeHref(`/checkout/pay/${order.number}`, locale),
    resultPage: localeHref(`/checkout/result/${order.number}`, locale),
  };
}

/** Orders that no longer wait for an online payment are past this page. */
export function settled(state: PayState): boolean {
  return state === "paid" || state === "cod" || state === "closed";
}
