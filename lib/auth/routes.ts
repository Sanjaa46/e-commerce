import { safeNext } from "@/lib/http/request";

/** Where a login, signup or reset may send the visitor next. */
const NEXT_PREFIXES = ["/account", "/checkout", "/order", "/cart", "/product", "/catalog", "/search"];

export function authNext(value: unknown, fallback = "/account"): string {
  return safeNext(value, NEXT_PREFIXES, fallback);
}

/** Appends `next` to an auth page link unless it is the default. */
export function withNext(path: string, next: string, fallback = "/account"): string {
  return next === fallback ? path : `${path}${path.includes("?") ? "&" : "?"}next=${encodeURIComponent(next)}`;
}
