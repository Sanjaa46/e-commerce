import "server-only";
import { eq } from "drizzle-orm";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { secretKey } from "@/lib/auth/secrets";
import { currentCustomer } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { orders } from "@/lib/db/schema";
import { isHttps } from "@/lib/http/request";

/*
 * A guest may see the payment and result pages of the orders placed in this browser:
 * their numbers ride in the signed httpOnly `tal_orders` cookie (the last ten).
 * Logged-in customers see their own orders through the session instead.
 */

export const ORDERS_COOKIE = "tal_orders";
/** `TAL-10057` */
export const ORDER_NUMBER = /^TAL-\d{4,8}$/;
const TTL_SECONDS = 60 * 60 * 24 * 30;
const KEEP = 10;

export async function ordersFromCookie(): Promise<string[]> {
  const token = (await cookies()).get(ORDERS_COOKIE)?.value;
  if (!token || token.length > 4000) return [];
  try {
    const { payload } = await jwtVerify(token, secretKey("orders"), { algorithms: ["HS256"] });
    return Array.isArray(payload.n) ? payload.n.filter((n): n is string => typeof n === "string") : [];
  } catch {
    return [];
  }
}

export async function ordersCookie(request: Request, number: string): Promise<string> {
  const numbers = [number, ...(await ordersFromCookie()).filter((n) => n !== number)].slice(0, KEEP);
  const token = await new SignJWT({ n: numbers })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime(`${TTL_SECONDS}s`)
    .sign(secretKey("orders"));
  return [
    `${ORDERS_COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${TTL_SECONDS}`,
    isHttps(request) ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

/** The order's customer, or the browser that placed it, may see its pay and result pages. */
export async function canViewOrder(order: { number: string; customerId: string | null }, customerId: string | null) {
  if (customerId && order.customerId === customerId) return true;
  return (await ordersFromCookie()).includes(order.number);
}

/** The order, if this visitor may see it (its customer, or the browser that placed or tracked it). */
export async function findVisibleOrder(number: string) {
  if (!ORDER_NUMBER.test(number)) return null;
  const order = await getDb().select().from(orders).where(eq(orders.number, number)).get();
  if (!order) return null;
  const customer = await currentCustomer();
  return (await canViewOrder(order, customer?.id ?? null)) ? order : null;
}
