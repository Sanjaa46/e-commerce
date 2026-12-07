import { beforeEach, describe, expect, it } from "vitest";
import { clientAddress, LIMITS, recordMiss, resetRateLimits, retryAfter } from "@/lib/http/rate-limit";

/* Failure-counting limits for login and the order tracker (M5). */
beforeEach(() => resetRateLimits());

describe("failure-counting rate limits", () => {
  const limit = { max: 3, windowMs: 60_000 };

  it("lets a key try until it has missed `max` times in the window, then says how long to wait", () => {
    const t0 = 1_000_000;
    for (let i = 0; i < 3; i++) {
      expect(retryAfter("k", limit, t0 + i * 1000)).toBe(0);
      recordMiss("k", limit, t0 + i * 1000);
    }
    expect(retryAfter("k", limit, t0 + 3000)).toBe(57); // the first miss leaves the window at t0 + 60 s
    expect(retryAfter("k", limit, t0 + 60_001)).toBe(0);
    expect(retryAfter("other", limit, t0 + 3000)).toBe(0);
  });

  it("forgets misses older than the window", () => {
    recordMiss("k", limit, 0);
    recordMiss("k", limit, 1);
    recordMiss("k", limit, 120_000);
    expect(retryAfter("k", limit, 120_001)).toBe(0);
  });

  it("stays bounded however many addresses miss", () => {
    for (let i = 0; i < 10_050; i++) recordMiss(`flood:${i}`, limit, 5);
    // the oldest keys were dropped; the newest are still counted
    expect(retryAfter("flood:0", { max: 1, windowMs: 60_000 }, 6)).toBe(0);
    expect(retryAfter("flood:10049", { max: 1, windowMs: 60_000 }, 6)).toBeGreaterThan(0);
  });

  it("login allows 10 wrong passwords per account and 30 per address in 15 minutes; the tracker 20 misses", () => {
    expect(LIMITS.loginByAccount).toEqual({ max: 10, windowMs: 900_000 });
    expect(LIMITS.loginByAddress).toEqual({ max: 30, windowMs: 900_000 });
    expect(LIMITS.trackByAddress).toEqual({ max: 20, windowMs: 900_000 });
  });
});

describe("the client's address", () => {
  const req = (xff?: string) => new Request("http://x/", { headers: xff ? { "x-forwarded-for": xff } : {} });

  it("is the last X-Forwarded-For entry — the one Caddy appended", () => {
    expect(clientAddress(req("203.0.113.9"))).toBe("203.0.113.9");
    expect(clientAddress(req("10.0.0.1, 198.51.100.4"))).toBe("198.51.100.4");
    expect(clientAddress(req("2001:db8::1"))).toBe("2001:db8::1");
  });

  it("is unknown without a proxy or with nonsense, so per-address limits are skipped", () => {
    expect(clientAddress(req())).toBe("unknown");
    expect(clientAddress(req("<script>"))).toBe("unknown");
  });
});
