/*
 * Edge-safe access to the two secrets the middleware needs. Production refuses to
 * run without them (lib/env.ts); development falls back to fixed local values.
 */
const DEV_SESSION_SECRET = "dev-only-session-secret-change-me-0123456789";
const DEV_LAB_PASSCODE = "tal-lab";

export function sessionSecret(): string {
  const value = process.env.SESSION_SECRET;
  if (value && value.length >= 32) return value;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set (at least 32 characters) in production");
  }
  return DEV_SESSION_SECRET;
}

export function labPasscode(): string {
  const value = process.env.LAB_PASSCODE;
  if (value && value.length >= 6) return value;
  if (process.env.NODE_ENV === "production") {
    throw new Error("LAB_PASSCODE must be set (at least 6 characters) in production");
  }
  return DEV_LAB_PASSCODE;
}

export function secretKey(purpose: string): Uint8Array {
  return new TextEncoder().encode(`${purpose}:${sessionSecret()}`);
}
