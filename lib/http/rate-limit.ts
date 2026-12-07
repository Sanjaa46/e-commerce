/*
 * Failure-counting rate limits for the two forms that answer whether a secret was right:
 * login (an e-mail or phone and a password) and the order tracker (an order number and
 * its phone). Only misses count, so a person who gets it right is never slowed; a guesser
 * is stopped after a handful. In memory, per server process — the site runs as one
 * (docs/01 §7) — and bounded, so a flood of addresses cannot grow it without end.
 */

export type Limit = { max: number; windowMs: number };

export const LIMITS = {
  /** Wrong passwords from one address. */
  loginByAddress: { max: 30, windowMs: 15 * 60_000 },
  /** Wrong passwords for one e-mail or phone, from anywhere. */
  loginByAccount: { max: 10, windowMs: 15 * 60_000 },
  /** Order-number and phone pairs that match nothing, from one address. */
  trackByAddress: { max: 20, windowMs: 15 * 60_000 },
} as const satisfies Record<string, Limit>;

const MAX_KEYS = 10_000;
const misses = new Map<string, number[]>();

function recent(key: string, limit: Limit, now: number): number[] {
  const kept = (misses.get(key) ?? []).filter((t) => now - t < limit.windowMs);
  if (kept.length) misses.set(key, kept);
  else misses.delete(key);
  return kept;
}

/** Seconds until another try is allowed, or 0 when the key may try now. */
export function retryAfter(key: string, limit: Limit, now = Date.now()): number {
  const kept = recent(key, limit, now);
  if (kept.length < limit.max) return 0;
  return Math.max(1, Math.ceil((kept[kept.length - limit.max]! + limit.windowMs - now) / 1000));
}

export function recordMiss(key: string, limit: Limit, now = Date.now()) {
  const kept = recent(key, limit, now);
  kept.push(now);
  misses.delete(key); // re-insert: the map's order is oldest-first for the cap below
  misses.set(key, kept);
  while (misses.size > MAX_KEYS) misses.delete(misses.keys().next().value!);
}

/** For tests. */
export function resetRateLimits() {
  misses.clear();
}

/**
 * The client's address. Caddy (docs/DEPLOY.md) appends the address it saw to
 * X-Forwarded-For and does not trust a client's own, so the last entry is the real one.
 * Without a proxy there is nothing trustworthy: "unknown", and callers skip per-address
 * limits then — one shared bucket would let a few wrong guesses lock everyone out.
 */
export function clientAddress(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const last = forwarded?.split(",").at(-1)?.trim();
  return last && /^[0-9a-fA-F:.]{2,45}$/.test(last) ? last : "unknown";
}
