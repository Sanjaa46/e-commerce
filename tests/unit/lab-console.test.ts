import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { NextRequest, type NextFetchEvent } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/*
 * The /lab console (docs/02 §10.10, docs/03 §6.1 and §9): the cart planner and the
 * other scenarios, the content edits and the 410 the middleware gives a retired help
 * page, the sitemap's <lastmod>, campaign visits, the merged event list and the
 * status lights.
 */
const dir = mkdtempSync(path.join(tmpdir(), "tal-lab-console-"));
process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
delete process.env.VOICOLLO_WIDGET_KEY;
delete process.env.VOICOLLO_API_KEY;
delete process.env.VOICOLLO_IDENTITY_SECRET;
delete process.env.VOICOLLO_WEBHOOK_SECRET;
delete process.env.VOICOLLO_USE_STUB;

const { closeDb, getDb } = await import("@/lib/db/client");
const { migrateDatabase } = await import("@/lib/db/bootstrap");
const { seedDatabase } = await import("@/lib/seed/seed");
const schema = await import("@/lib/db/schema");
const { eq } = await import("drizzle-orm");
const { readCart } = await import("@/lib/cart/cart");
const scenarios = await import("@/lib/lab/scenarios");
const overrides = await import("@/lib/content/overrides");
const { helpPage } = await import("@/lib/content/content");
const { isRetiredPath, goneHtml } = await import("@/lib/content/gone");
const visits = await import("@/lib/lab/visits");
const { lastEvents } = await import("@/lib/lab/events");
const { labStatus } = await import("@/lib/lab/status");
const { LAB_SETTING, writeLabSetting } = await import("@/lib/lab/settings");
const { elapsed, formatClock } = await import("@/lib/i18n/format");
const { middleware } = await import("@/middleware");
const sitemap = await import("@/app/sitemap.xml/route");
const robots = await import("@/app/robots.txt/route");
const crawl = await import("@/lib/lab/crawl");

beforeAll(async () => {
  await migrateDatabase();
  await seedDatabase({ now: new Date("2026-12-05T06:00:00Z") });
});

afterAll(() => {
  closeDb();
  rmSync(dir, { recursive: true, force: true });
});

async function newCart() {
  const id = `lab-test-${Math.random().toString(36).slice(2, 14)}`;
  const now = new Date();
  await getDb().insert(schema.carts).values({ id, createdAt: now, updatedAt: now });
  return id;
}

const pending: Promise<unknown>[] = [];
const event = { waitUntil: (p: Promise<unknown>) => void pending.push(p) } as unknown as NextFetchEvent;
const get = (url: string, headers: Record<string, string> = {}) =>
  middleware(new NextRequest(new URL(url, "http://localhost:3000"), { headers }), event);

describe("the cart scenario", () => {
  it("plans the fewest pieces that land within 10,000₮ above the target", () => {
    const candidates = [
      { variantId: 1, price: 259_000, max: 3 },
      { variantId: 2, price: 129_000, max: 10 },
      { variantId: 3, price: 19_000, max: 10 },
      { variantId: 4, price: 29_000, max: 10 },
    ];
    expect(scenarios.planCart(candidates, 250_000)).toEqual({
      lines: [{ variantId: 1, qty: 1, price: 259_000 }],
      total: 259_000,
      items: 1,
    });
    // 140,000: one piece cannot land in [140k, 150k); 129k + 19k = 148k can.
    const plan = scenarios.planCart(candidates, 140_000)!;
    expect(plan.total).toBe(148_000);
    expect(plan.items).toBe(2);
  });

  it("respects stock, and falls back to the smallest total above the target", () => {
    const plan = scenarios.planCart([{ variantId: 9, price: 400_000, max: 1 }], 250_000)!;
    expect(plan).toEqual({ lines: [{ variantId: 9, qty: 1, price: 400_000 }], total: 400_000, items: 1 });
    const limited = scenarios.planCart([{ variantId: 5, price: 19_000, max: 2 }], 50_000);
    expect(limited).toBeNull();
  });

  it.each(scenarios.CART_TARGETS)(
    "fills a real cart for %i₮ on the correct side of the playbook thresholds",
    async (target) => {
      const cartId = await newCart();
      const plan = await scenarios.fillCartTo(cartId, target);
      expect(plan).not.toBeNull();
      expect(plan!.total).toBeGreaterThanOrEqual(target);
      expect(plan!.total).toBeLessThan(target + scenarios.CART_WINDOW);
      expect(plan!.items).toBeLessThanOrEqual(scenarios.MAX_SCENARIO_ITEMS);
      const cart = await readCart("mn", cartId);
      // cart_value is what Voicollo gets: the same total, no promo.
      expect(cart.valueMnt).toBe(plan!.total);
      expect(cart.promo).toBeNull();
      // R2 (≥ 150,000₮): 140k stays under, 160k goes over.
      if (target === 140_000) expect(cart.valueMnt).toBeLessThan(150_000);
      if (target === 160_000) expect(cart.valueMnt).toBeGreaterThanOrEqual(150_000);
    },
  );

  it("replaces what the cart held and drops a promo code", async () => {
    const cartId = await newCart();
    await scenarios.fillCartTo(cartId, 600_000);
    await getDb().update(schema.carts).set({ promoCode: "TAL10" }).where(eq(schema.carts.id, cartId));
    const plan = await scenarios.fillCartTo(cartId, 160_000);
    const cart = await readCart("mn", cartId);
    expect(cart.valueMnt).toBe(plan!.total);
    expect(cart.promo).toBeNull();
  });

  it("never offers the gift card, the test product or anything sold out or unlisted", async () => {
    const candidates = await scenarios.cartCandidates();
    const ids = new Set(candidates.map((c) => c.variantId));
    const rows = await getDb()
      .select({
        id: schema.variants.id,
        sku: schema.products.sku,
        status: schema.products.status,
        stock: schema.variants.stock,
      })
      .from(schema.variants)
      .innerJoin(schema.products, eq(schema.products.id, schema.variants.productId));
    for (const row of rows.filter((r) => ids.has(r.id))) {
      expect(row.sku).not.toMatch(/^TAL-[GT]-/);
      expect(row.status).toBe("active");
      expect(row.stock === null || row.stock > 0).toBe(true);
    }
    expect(candidates.length).toBeGreaterThan(50);
  });
});

describe("the return-policy edit (N-03)", () => {
  it("changes only the courier-return sentence, in both languages, and keeps the title and summary", async () => {
    const before = { mn: (await helpPage("butsaalt", "mn"))!, en: (await helpPage("butsaalt", "en"))! };
    await overrides.setReturnPolicyEdited(true);
    for (const locale of ["mn", "en"] as const) {
      const page = (await helpPage("butsaalt", locale))!;
      const html = page.segments.map((s) => (s.kind === "html" ? s.html : "")).join("");
      expect(page.overridden).toBe(true);
      expect(html).toContain(overrides.RETURN_POLICY_EDIT[locale].to);
      expect(html).not.toContain(overrides.RETURN_POLICY_EDIT[locale].from);
      expect(page.title).toBe(before[locale].title);
      expect(page.description).toBe(before[locale].description);
      // The 14-day window, which the FAQ on this page repeats, is untouched.
      expect(html).toContain(locale === "mn" ? "14 хоногийн дотор" : "within 14 days");
    }
    const state = await overrides.contentScenarioState();
    expect(state.returnPolicy?.overridden).toBe(true);
  });

  it("a restore brings the original text back and is itself a change", async () => {
    const edited = (await overrides.contentState(overrides.RETURN_POLICY.key))!;
    await new Promise((r) => setTimeout(r, 5));
    await overrides.setReturnPolicyEdited(false);
    const page = (await helpPage("butsaalt", "mn"))!;
    expect(page.overridden).toBe(false);
    expect(page.segments.map((s) => (s.kind === "html" ? s.html : "")).join("")).toContain("5,000₮");
    const restored = (await overrides.contentState(overrides.RETURN_POLICY.key))!;
    expect(restored.updatedAt.getTime()).toBeGreaterThan(edited.updatedAt.getTime());
    expect((await overrides.contentScenarioState()).returnPolicy).toBeNull();
  });
});

describe("retiring a help page (N-04)", () => {
  it("the middleware answers 410 in either language, and only for that page", async () => {
    expect((await get("/help/belgiin-kart")).status).not.toBe(410);
    await overrides.setHelpRetired("belgiin-kart", true);
    expect(await isRetiredPath("/help/belgiin-kart")).toBe(true);
    expect(await isRetiredPath("/help/belgiin-kart/")).toBe(true);
    expect(await isRetiredPath("/help/khurgelt")).toBe(false);
    expect(await isRetiredPath("/product/belgiin-kart")).toBe(false);
    const gone = await get("/help/belgiin-kart");
    expect(gone.status).toBe(410);
    expect(gone.headers.get("content-type")).toContain("text/html");
    const html = await gone.text();
    expect(html).toContain('<html lang="mn">');
    expect(html).toContain('href="/help"');
    const english = await get("/help/belgiin-kart?lang=en");
    expect(english.status).toBe(410);
    expect(await english.text()).toContain('<html lang="en">');
    expect((await get("/help/khurgelt")).status).not.toBe(410);
    expect((await helpPage("belgiin-kart", "mn"))!.retired).toBe(true);
  });

  it("the sitemap drops it, and the help centre's <lastmod> moves", async () => {
    const xml = await (await sitemap.GET(new Request("http://localhost:3000/sitemap.xml"))).text();
    expect(xml).not.toContain("/help/belgiin-kart<");
    expect(xml).toContain("/help/gishuunchlel</loc>");
    const retiredAt = (await overrides.contentState("help/belgiin-kart"))!.updatedAt;
    const stamp = retiredAt.toISOString().replace(/\.\d{3}Z$/, "+00:00");
    expect(xml).toMatch(new RegExp(`<loc>[^<]*/help</loc><lastmod>${stamp.replace(/\+/g, "\\+")}</lastmod>`));
  });

  it("brought back, it answers again and returns to the sitemap", async () => {
    await overrides.setHelpRetired("belgiin-kart", false);
    expect(await isRetiredPath("/help/belgiin-kart")).toBe(false);
    expect((await get("/help/belgiin-kart")).status).not.toBe(410);
    expect(await (await sitemap.GET(new Request("http://localhost:3000/sitemap.xml"))).text()).toContain(
      "/help/belgiin-kart</loc>",
    );
    expect((await overrides.contentScenarioState()).retired).toEqual([]);
  });

  it("the gone page is a small accessible document", () => {
    const html = goneHtml("en");
    expect(html).toMatch(/<title>[^<]+<\/title>/);
    expect(html).toContain("<main>");
    expect(html).toContain("<h1>");
  });
});

describe("the sitemap after an edit", () => {
  it("only the edited page's <lastmod> carries the edit time", async () => {
    // <lastmod> has one-second precision: step past the second of the earlier changes.
    await new Promise((r) => setTimeout(r, 1100));
    await overrides.setReturnPolicyEdited(true);
    const at = (await overrides.contentState(overrides.RETURN_POLICY.key))!.updatedAt;
    const stamp = at.toISOString().replace(/\.\d{3}Z$/, "+00:00");
    const xml = await (await sitemap.GET(new Request("http://localhost:3000/sitemap.xml"))).text();
    const stamped = [...xml.matchAll(/<loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod>/g)]
      .filter((m) => m[2] === stamp)
      .map((m) => new URL(m[1]!).pathname);
    expect([...new Set(stamped)]).toEqual(["/help/butsaalt"]);
    await overrides.setReturnPolicyEdited(false);
  });
});

describe("campaign visits (K-03)", () => {
  it("reads utm tags, lower-casing source and channel", () => {
    expect(visits.utmFrom(new URLSearchParams("utm_source=ChatBridge&utm_medium=Telegram&utm_campaign=Dec"))).toEqual({
      source: "chatbridge",
      medium: "telegram",
      campaign: "Dec",
      content: null,
    });
    expect(visits.utmFrom(new URLSearchParams("utm_medium=web"))).toBeNull();
    expect(visits.utmFrom(new URLSearchParams(`utm_source=${"x".repeat(300)}`))?.source).toHaveLength(100);
  });

  it("counts page views, not prefetches or client navigations", () => {
    expect(visits.isPageView(new Headers())).toBe(true);
    expect(visits.isPageView(new Headers({ "sec-fetch-dest": "document" }))).toBe(true);
    expect(visits.isPageView(new Headers({ "sec-fetch-dest": "empty" }))).toBe(false);
    expect(visits.isPageView(new Headers({ "sec-purpose": "prefetch;prerender" }))).toBe(false);
    expect(visits.isPageView(new Headers({ purpose: "prefetch" }))).toBe(false);
  });

  it("the middleware records a chat link's visit, and /lab/analytics counts it by channel and page", async () => {
    const before = await visits.visitCount();
    await get("/product/noolooran-tsamts-classic?utm_source=chatbridge&utm_medium=telegram", {
      "sec-fetch-dest": "document",
    });
    await get("/product/noolooran-tsamts-classic?utm_source=chatbridge&utm_medium=web");
    await get("/product/noolooran-tsamts-classic?utm_source=chatbridge&utm_medium=web", { "sec-fetch-dest": "empty" });
    await get("/collections/winter?utm_source=newsletter");
    await get("/lab?utm_source=chatbridge");
    await Promise.all(pending);
    expect(await visits.visitCount()).toBe(before + 2);
    const stats = await visits.chatVisitStats();
    expect(stats.total).toBe(before + 2);
    expect(stats.day).toBe(before + 2);
    expect(stats.byMedium).toEqual(
      expect.arrayContaining([
        { medium: "telegram", n: 1 },
        { medium: "web", n: 1 },
      ]),
    );
    expect(stats.byPath[0]).toEqual({ path: "/product/noolooran-tsamts-classic", n: 2 });
    expect(stats.otherSources).toEqual([{ source: "newsletter", n: 1 }]);
    expect(stats.recent[0]?.utmMedium).toBe("web");
  });
});

describe("the crawl log (docs/03 §0, playbook N-01)", () => {
  const BOT = { "user-agent": "Mozilla/5.0 (compatible; VoicolloBot/1.0; +https://voicollo.example/bot)" };

  it("knows what robots.txt closes", () => {
    for (const path of [
      "/cart",
      "/checkout",
      "/checkout/pay/TAL-10001",
      "/account/orders",
      "/lab",
      "/admin/sync",
      "/api/tools/v1/stores",
    ])
      expect(crawl.isClosedPath(path)).toBe(true);
    for (const path of ["/", "/help/khurgelt", "/cartoon", "/accounts-faq", "/laboratory", "/product/x"])
      expect(crawl.isClosedPath(path)).toBe(false);
  });

  it("logs robots.txt, the sitemap and every page the crawler asks for, flagging closed ones", async () => {
    const before = await crawl.crawlStats();
    expect((await robots.GET(new Request("http://localhost:3000/robots.txt", { headers: BOT }))).status).toBe(200);
    expect((await sitemap.GET(new Request("http://localhost:3000/sitemap.xml", { headers: BOT }))).status).toBe(200);
    await get("/help/khurgelt", BOT);
    await get("/help/khurgelt?lang=en", BOT);
    await get("/cart", BOT);
    expect((await get("/lab", BOT)).status).toBe(307);
    await get("/help/khurgelt"); // a person: not the crawler's business
    await Promise.all(pending);
    const stats = await crawl.crawlStats();
    expect(stats.robotsAt).not.toBeNull();
    expect(stats.sitemapAt).not.toBeNull();
    expect(stats.day).toBe(before.day + 6);
    expect(stats.closed.map((c) => c.path).slice(0, 2)).toEqual(["/lab", "/cart"]);
    expect(stats.closed[0]).toMatchObject({ status: 307, note: "closed by robots.txt" });
    const page = stats.recent.find((c) => c.path === "/help/khurgelt" && c.query === "lang=en");
    expect(page).toMatchObject({ method: "GET", status: crawl.HANDED_TO_PAGE });
    expect(stats.recent.find((c) => c.path === "/sitemap.xml")).toMatchObject({ status: 200 });
  });

  it("a retired page shows as the 410 the crawler got", async () => {
    await overrides.setHelpRetired("gishuunchlel", true);
    await get("/help/gishuunchlel", BOT);
    await Promise.all(pending);
    expect((await crawl.crawlStats()).recent[0]).toMatchObject({ path: "/help/gishuunchlel", status: 410 });
    await overrides.setHelpRetired("gishuunchlel", false);
  });

  it("stays out of the overview's event list", async () => {
    expect((await lastEvents(50)).some((e) => e.kind === "crawl")).toBe(false);
  });
});

describe("last events", () => {
  it("merges webhooks, tool calls and requests in and out, newest first", async () => {
    const db = getDb();
    const t0 = Date.now() + 60_000;
    await db.insert(schema.voicolloEvents).values({
      eventId: "evt_lab_1",
      type: "order.created",
      receivedAt: new Date(t0 + 4000),
      signature: "valid",
      responseStatus: 200,
      payload: JSON.stringify({ id: "evt_lab_1", type: "order.created", data: { number: "CB-10007" } }),
    });
    await db.insert(schema.toolCalls).values({
      at: new Date(t0 + 3000),
      tool: "get_order_status",
      method: "GET",
      path: "/api/tools/v1/order-status",
      params: JSON.stringify({ order_number: "TAL-10023" }),
      status: 200,
      durationMs: 41,
      auth: "ok",
    });
    await db.insert(schema.inboundCalls).values({
      at: new Date(t0 + 2000),
      channel: "feed",
      method: "GET",
      path: "/feeds/products.json",
      status: 200,
      durationMs: 12,
    });
    await db.insert(schema.outboundCalls).values({
      at: new Date(t0 + 1000),
      kind: "public_api.products",
      method: "POST",
      url: "https://api.voicollo.example/public-api/v1/products/bulk",
      status: 401,
      durationMs: 90,
      note: "70 items · tal-sync-x-p1",
    });
    await db.insert(schema.voicolloEvents).values({
      eventId: "evt_lab_2",
      type: "order.paid",
      receivedAt: new Date(t0 + 500),
      signature: "invalid",
      responseStatus: 401,
      payload: JSON.stringify({ data: { number: "CB-SECRET" } }),
    });
    const events = (await lastEvents(5)).slice(0, 5);
    expect(events.map((e) => e.kind)).toEqual(["webhook", "tool", "feed", "public_api.products", "webhook"]);
    expect(events[0]).toMatchObject({ name: "order.created", ref: "CB-10007", signature: "valid", status: 200 });
    expect(events[1]).toMatchObject({
      name: "get_order_status",
      ref: "TAL-10023",
      durationMs: 41,
      href: "/lab/tool-calls",
    });
    expect(events[2]).toMatchObject({ direction: "in", name: "GET /feeds/products.json", href: "/lab/feeds" });
    expect(events[3]).toMatchObject({ direction: "out", name: "POST /public-api/v1/products/bulk", status: 401 });
    // An unverified event's contents are not trusted, not even for a reference.
    expect(events[4]).toMatchObject({ signature: "invalid", ref: null });
  });
});

describe("status lights", () => {
  const origin = "https://shop-test.example.mn";
  const site = { url: origin, source: "env" as const };
  const light = async (key: string) => (await labStatus(site, origin)).lights.find((l) => l.key === key)!;

  it("starts with the address Voicollo is given", async () => {
    const lights = (await labStatus(site, origin)).lights;
    // The test SITE_URL is .env.example's example domain: usable for tests, not for Voicollo.
    expect(lights[0]).toMatchObject({ key: "address", state: "example", tone: "warn", site: origin });
    const live = { url: "https://shop.tal-test.mn", source: "env" as const };
    expect((await labStatus(live, live.url)).lights[0]).toMatchObject({ key: "address", state: "env", tone: "ok" });
    expect((await labStatus(site, "https://warm-felt.trycloudflare.com")).lights[0]).toMatchObject({
      key: "address",
      state: "mismatch",
      tone: "bad",
    });
  });

  it("with nothing set up, the widget is off and the keys are missing", async () => {
    expect(await light("widget")).toMatchObject({ state: "off", tone: "warn", reason: "no_key" });
    expect(await light("origin")).toMatchObject({ state: "off" });
    expect(await light("identity")).toMatchObject({ state: "missing", tone: "warn" });
    expect(await light("apiKey")).toMatchObject({ state: "missing" });
    expect(await light("webhookSecret")).toMatchObject({ state: "missing" });
  });

  it("follows the bridge's reports: ready proves the origin, a timeout blames it", async () => {
    await writeLabSetting(LAB_SETTING.widgetMode, "auto");
    await writeLabSetting(LAB_SETTING.voicolloWidgetKey, "pk_live_test");
    await writeLabSetting(LAB_SETTING.voicolloApiUrl, "https://api.voicollo.example");
    const db = getDb();
    const report = (widgetReady: boolean, reason: string) =>
      db
        .insert(schema.contextLogs)
        .values({ at: new Date(), cartValue: 250_000, path: "/cart", reason, widgetReady, identity: null });
    await report(false, "timeout");
    expect(await light("widget")).toMatchObject({ state: "timeout", tone: "bad" });
    expect(await light("origin")).toMatchObject({ state: "blocked", tone: "bad", origin });
    await report(true, "load");
    expect(await light("widget")).toMatchObject({ state: "ready", tone: "ok" });
    expect(await light("origin")).toMatchObject({ state: "allowed", tone: "ok" });
    const status = await labStatus(site, origin);
    expect(status.context).toMatchObject({ cartValue: 250_000, path: "/cart" });
    expect(status.identityName).toBeNull();
  });

  it("names the identity the last page carried", async () => {
    const batbold = (await getDb()
      .select()
      .from(schema.customers)
      .where(eq(schema.customers.persona, "batbold"))
      .get())!;
    await getDb()
      .insert(schema.contextLogs)
      .values({ at: new Date(), cartValue: 0, path: "/", reason: "load", widgetReady: true, identity: batbold.id });
    expect((await labStatus(site, origin)).identityName).toBe(batbold.name);
  });

  it("reads the API key's light from the last public-API answer", async () => {
    await writeLabSetting(LAB_SETTING.voicolloApiKey, "vk_test_key");
    const db = getDb();
    await db.delete(schema.outboundCalls);
    expect(await light("apiKey")).toMatchObject({ state: "unused", tone: "idle" });
    const call = (status: number) =>
      db
        .insert(schema.outboundCalls)
        .values({ at: new Date(), kind: "public_api.faq", method: "PUT", url: "https://x/faq", status });
    await call(403);
    expect(await light("apiKey")).toMatchObject({ state: "refused", tone: "bad", status: 403 });
    await call(500);
    expect(await light("apiKey")).toMatchObject({ state: "failing", tone: "warn" });
    await call(200);
    expect(await light("apiKey")).toMatchObject({ state: "ok", tone: "ok", status: 200 });
  });

  it("shows the webhook secret and the last webhook's signature", async () => {
    await writeLabSetting(LAB_SETTING.voicolloWebhookSecret, "whsec_lab_test");
    expect(await light("webhookSecret")).toMatchObject({ state: "set", tone: "ok" });
    await getDb()
      .insert(schema.voicolloEvents)
      .values({
        eventId: "evt_lab_3",
        type: "csat.submitted",
        receivedAt: new Date(Date.now() + 120_000),
        signature: "stale",
        responseStatus: 401,
      });
    expect(await light("lastWebhook")).toMatchObject({ state: "invalid", tone: "bad", type: "csat.submitted" });
  });

  it("stub mode has no origin check and signs identity with a test secret", async () => {
    await writeLabSetting(LAB_SETTING.widgetMode, "stub");
    expect(await light("origin")).toMatchObject({ state: "stub", tone: "idle" });
    expect(await light("identity")).toMatchObject({ state: "stub" });
    await writeLabSetting(LAB_SETTING.widgetMode, null);
  });
});

describe("time helpers", () => {
  it("formats clock times in Ulaanbaatar with seconds", () => {
    expect(formatClock(new Date("2026-12-05T04:04:31Z"))).toBe("12:04:31");
  });
  it("says how long ago, in whole units", () => {
    const now = new Date("2026-12-07T12:00:00Z");
    expect(elapsed(new Date("2026-12-07T11:59:40Z"), now)).toEqual({ unit: "now", n: 0 });
    expect(elapsed(new Date("2026-12-07T11:58:00Z"), now)).toEqual({ unit: "minutes", n: 2 });
    expect(elapsed(new Date("2026-12-07T09:00:00Z"), now)).toEqual({ unit: "hours", n: 3 });
    expect(elapsed(new Date("2026-12-04T12:00:00Z"), now)).toEqual({ unit: "days", n: 3 });
  });
});
