import "server-only";
import { createHash } from "node:crypto";
import { eq, or } from "drizzle-orm";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { cache } from "react";
import { getDb } from "@/lib/db/client";
import { customers } from "@/lib/db/schema";
import { isHttps } from "@/lib/http/request";
import { secretKey } from "./secrets";

/*
 * Customer sessions: a signed JWT (HS256, SESSION_SECRET) in the httpOnly
 * `tal_session` cookie. It names the customer and carries a fingerprint of their
 * password hash, so changing or resetting a password ends every older session.
 */

export const SESSION_COOKIE = "tal_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

export type SessionCustomer = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  loyaltyPoints: number;
  marketingConsent: boolean;
  preferredLocale: "mn" | "en";
  persona: string | null;
};

function passwordFingerprint(passwordHash: string): string {
  return createHash("sha256").update(passwordHash).digest("base64url").slice(0, 12);
}

export async function issueSession(customerId: string, passwordHash: string): Promise<string> {
  return new SignJWT({ pf: passwordFingerprint(passwordHash) })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(customerId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey("session"));
}

/** The customer a session token names, if it is valid and their password has not changed since. */
export async function customerFromToken(token: string | undefined): Promise<SessionCustomer | null> {
  if (!token || token.length > 2000) return null;
  let sub: string;
  let pf: unknown;
  try {
    const { payload } = await jwtVerify(token, secretKey("session"), { algorithms: ["HS256"] });
    if (typeof payload.sub !== "string") return null;
    sub = payload.sub;
    pf = payload.pf;
  } catch {
    return null;
  }
  const row = await getDb().select().from(customers).where(eq(customers.id, sub)).get();
  if (!row || row.isAdmin || pf !== passwordFingerprint(row.passwordHash)) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    loyaltyPoints: row.loyaltyPoints,
    marketingConsent: row.marketingConsent,
    preferredLocale: row.preferredLocale,
    persona: row.persona,
  };
}

/** The logged-in customer for this request, or null. */
export const currentCustomer = cache(async (): Promise<SessionCustomer | null> => {
  return customerFromToken((await cookies()).get(SESSION_COOKIE)?.value);
});

export function sessionCookie(request: Request, token: string): string {
  return [
    `${SESSION_COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${SESSION_TTL_SECONDS}`,
    isHttps(request) ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

export function clearedSessionCookie(request: Request): string {
  return [`${SESSION_COOKIE}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0", isHttps(request) ? "Secure" : ""]
    .filter(Boolean)
    .join("; ");
}

/** A storefront customer (never the back-office admin) by e-mail or phone. */
export async function findCustomer(by: { email: string } | { phone: string }) {
  const db = getDb();
  const where = "email" in by ? eq(customers.email, by.email) : eq(customers.phone, by.phone);
  const row = await db.select().from(customers).where(where).get();
  return row && !row.isAdmin ? row : null;
}

/** True when either contact detail already belongs to an account. */
export async function contactTaken(email: string | null, phone: string): Promise<"email" | "phone" | null> {
  const db = getDb();
  const rows = await db
    .select({ email: customers.email, phone: customers.phone })
    .from(customers)
    .where(email ? or(eq(customers.email, email), eq(customers.phone, phone)) : eq(customers.phone, phone))
    .all();
  if (rows.some((r) => r.phone === phone)) return "phone";
  if (email && rows.some((r) => r.email === email)) return "email";
  return null;
}
