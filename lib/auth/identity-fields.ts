import { randomBytes } from "node:crypto";
import { z } from "zod";
import { normalizePhone } from "@/lib/i18n/format";

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** `cust_` + 14 Crockford base-32 characters, the form docs/03 §1.2 shows (D-014). */
export function newCustomerId(): string {
  let id = "";
  for (const byte of randomBytes(14)) id += CROCKFORD[byte & 31];
  return `cust_${id}`;
}

const email = z.string().email().max(200);

/** An 8-digit Mongolian number from what a person typed (spaces, dashes, +976 allowed), or null. */
export function parsePhone(raw: string): string | null {
  const digits = normalizePhone(raw);
  return /^\d{8}$/.test(digits) ? digits : null;
}

export function normalizeEmail(raw: string): string | null {
  const value = raw.trim().toLowerCase();
  return email.safeParse(value).success ? value : null;
}

/** What a customer types to log in or reset a password: an e-mail address or a phone number. */
export function parseIdentifier(raw: string): { email: string } | { phone: string } | null {
  const value = raw.trim();
  if (value.includes("@")) {
    const e = normalizeEmail(value);
    return e ? { email: e } : null;
  }
  const phone = parsePhone(value);
  return phone ? { phone } : null;
}
