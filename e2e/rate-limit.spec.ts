import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

/*
 * Guessing is stopped (M5): wrong passwords per account, unmatched order lookups per
 * address. Only misses count, so the people who get it right are never slowed.
 */
const ORIGIN = "http://localhost:3200";

test.describe("rate limits on guessing", () => {
  test("ten wrong passwords for one account pause its logins; other accounts still work", async ({ request, page }) => {
    const identifier = `nobody-${Date.now()}@example.mn`;
    const attempt = () =>
      request.post("/api/auth/login", {
        form: { identifier, password: "not-the-password" },
        headers: { origin: ORIGIN, accept: "application/json" },
      });
    for (let i = 0; i < 10; i++) expect((await attempt()).status()).toBe(422);
    const paused = await attempt();
    expect(paused.status()).toBe(429);
    expect(Number(paused.headers()["retry-after"])).toBeGreaterThan(0);
    expect(await paused.json()).toEqual({ ok: false, errors: { form: "rate" } });
    await loginAs(page, "Батболд");
  });

  test("twenty unmatched order lookups from one address pause the tracker for it", async ({ request }) => {
    const address = `198.51.100.${(Date.now() % 200) + 20}`;
    const lookup = (from: string) =>
      request.post("/api/order/track", {
        form: { number: "TAL-99999", phone: "99009999" },
        headers: { origin: ORIGIN, accept: "application/json", "x-forwarded-for": from },
      });
    for (let i = 0; i < 20; i++) expect((await lookup(address)).status()).toBe(422);
    expect((await lookup(address)).status()).toBe(429);
    // another address is not affected
    expect((await lookup("192.0.2.77")).status()).toBe(422);
  });

  test("a plain form post is sent back with the reason", async ({ request }) => {
    const identifier = `nobody-plain-${Date.now()}@example.mn`;
    for (let i = 0; i < 10; i++)
      await request.post("/api/auth/login", {
        form: { identifier, password: "not-the-password" },
        headers: { origin: ORIGIN },
        maxRedirects: 0,
      });
    const paused = await request.post("/api/auth/login", {
      form: { identifier, password: "not-the-password" },
      headers: { origin: ORIGIN },
      maxRedirects: 0,
    });
    expect(paused.status()).toBe(303);
    expect(paused.headers()["location"]).toContain("e_form=rate");
  });
});
