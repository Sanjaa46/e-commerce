import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, voicolloState } from "./helpers";

const GOBI = "/product/goviin-noolooran-tsamts";

async function contextValue(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      (window as unknown as { Voicollo: { getState: () => { context: { cart_value: number } } } }).Voicollo.getState()
        .context.cart_value,
  );
}

test.describe("catalog", () => {
  test("a category lists its active products with facets, filters and sort", async ({ page }) => {
    await page.goto("/catalog/emegtei");
    await expect(page.locator("h1")).toHaveText("Эмэгтэй");
    await expect(page.locator(".listing-count")).toHaveText("22 бараа");
    await expect(page.locator(".product-grid .card")).toHaveCount(22);
    // hidden and draft products never appear
    await expect(page.locator('[data-sku="TAL-W-SW-010"]')).toHaveCount(0);
    await expect(page.locator('[data-sku="TAL-W-DR-004"]')).toHaveCount(0);
    // filters are plain GET parameters, so the filtered page is server-rendered
    await page.goto("/catalog/emegtei?color=TRQ");
    await expect(page.locator(".product-grid .card")).toHaveCount(1);
    await expect(page.locator(".active-filters .filter-chip")).toHaveCount(1);
    await page.goto("/catalog/emegtei/palto?sort=price-asc");
    const prices = await page.locator(".card-price .price").allInnerTexts();
    const values = prices.map((p) => Number(p.replace(/[^\d]/g, "")));
    expect(values).toEqual([...values].sort((a, b) => a - b));
  });

  test("sale, new and collections are curated listings", async ({ page }) => {
    await page.goto("/sale");
    await expect(page.locator(".product-grid .card")).toHaveCount(11);
    await expect(page.locator(".product-grid .badge-sale").first()).toBeVisible();
    await page.goto("/collections/esgii-ger");
    await expect(page.locator("h1")).toHaveText("Эсгий гэр");
    await expect(page.locator(".product-grid .card").first()).toBeVisible();
  });

  test("search works across scripts", async ({ page }) => {
    await page.goto("/search?q=Cashmere%20Travel");
    await expect(page.locator('[data-sku="TAL-A-SC-003"]')).toBeVisible();
    // Latin letters find the Mongolian «Ороолт» category: all five scarves, plus the kids' hat-and-scarf set
    await page.goto("/search?q=oroolt");
    for (const sku of [
      "TAL-A-SC-001",
      "TAL-A-SC-002",
      "TAL-A-SC-003",
      "TAL-A-SC-004",
      "TAL-A-SC-005",
      "TAL-K-ST-001",
    ]) {
      await expect(page.locator(`[data-sku="${sku}"]`)).toBeVisible();
    }
    await page.goto("/search?q=noolooran%20tsamts");
    await expect(page.locator('[data-sku="TAL-W-SW-001"]')).toBeVisible();
    const robots = await page.locator('meta[name="googlebot"]').getAttribute("content");
    expect(robots).toBe("noindex");
  });

  test("the phone filter sheet opens, traps focus and closes", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto("/catalog/emegtei");
    await page.locator(".filter-open").click();
    const sheet = page.locator(".filter-panel[data-open]");
    await expect(sheet).toBeVisible();
    await expect(sheet).toHaveAttribute("role", "dialog");
    await page.keyboard.press("Escape");
    await expect(page.locator(".filter-panel[data-open]")).toHaveCount(0);
    await expect(page.locator(".filter-open")).toBeFocused();
  });
});

test.describe("product page", () => {
  test("carries Open Graph product tags and JSON-LD in <head> (docs/03 §1.4)", async ({ request }) => {
    const html = await (await request.get(GOBI)).text();
    const head = html.slice(0, html.indexOf("</head>"));
    expect(head).toContain('<meta property="og:type" content="product"');
    expect(head).toContain('<meta property="og:title" content="Говийн ноолууран цамц"');
    expect(head).toMatch(
      /<meta property="og:image" content="http:\/\/localhost:\d+\/media\/products\/TAL-W-SW-003-1\.jpg"/,
    );
    expect(head).toMatch(/<meta property="og:url" content="http:\/\/localhost:\d+\/product\/goviin-noolooran-tsamts"/);
    expect(head).toContain('<meta property="product:price:amount" content="389000"');
    expect(head).toContain('<meta property="product:price:currency" content="MNT"');
    expect(head).toContain('<meta property="product:availability" content="in stock"');
    expect(head).toContain('<meta name="description"');
    const ld =
      /<script type="application\/ld\+json">(\{"@context":"https:\/\/schema.org","@type":"Product".*?)<\/script>/.exec(
        html,
      );
    expect(ld).not.toBeNull();
    const product = JSON.parse(ld![1]!.replace(/\\u003c/g, "<"));
    expect(product.offers).toHaveLength(20);
    expect(product.offers.find((o: { sku: string }) => o.sku === "TAL-W-SW-003-CAM-L").availability).toBe(
      "https://schema.org/OutOfStock",
    );
    expect(product.offers[0].priceCurrency).toBe("MNT");
  });

  test("pictures come from the build-time renditions; Next's runtime resizer is off (D-019)", async ({
    page,
    request,
  }) => {
    await page.goto(GOBI);
    const first = page.locator(".gallery-img").first();
    await expect(first).toHaveJSProperty("complete", true);
    const shown = await first.evaluate((img: HTMLImageElement) => ({ src: img.currentSrc, width: img.naturalWidth }));
    expect(shown.src).toMatch(/\/media\/products\/r\/TAL-W-SW-003-1-\d+\.webp$/);
    expect(shown.width).toBeGreaterThan(0);
    expect((await request.get("/_next/image?url=%2Fmedia%2Fproducts%2FTAL-W-SW-003-1.jpg&w=320&q=75")).status()).toBe(
      404,
    );
    // The full-size original stays for Open Graph and JSON-LD.
    expect((await request.get("/media/products/TAL-W-SW-003-1.jpg")).status()).toBe(200);
    // The deliberately missing picture answers 404 in every size (docs/04 §3).
    expect((await request.get("/media/products/TAL-A-HT-002-2.jpg")).status()).toBe(404);
    expect((await request.get("/media/products/r/TAL-A-HT-002-2-320.webp")).status()).toBe(404);
  });

  test("hidden and draft products answer 404; the test product is reachable but noindex", async ({ request }) => {
    expect((await request.get("/product/khos-suljmel-tsamts")).status()).toBe(404);
    expect((await request.get("/product/khungun-suljmel-daashinz")).status()).toBe(404);
    const secret = await request.get("/product/nuuts-turshiltyn-baraa");
    expect(secret.status()).toBe(200);
    expect(await secret.text()).toContain('<meta name="googlebot" content="noindex"');
  });

  test("a sold-out variant shows store stock; low stock is announced", async ({ page }) => {
    await page.goto(GOBI);
    await page.locator(".size-chip", { hasText: /^L/ }).click();
    await expect(page.locator(".stock-line")).toContainText("Дууссан");
    await expect(page.locator(".buy-add")).toBeDisabled();
    await page.locator(".size-chip", { hasText: /^M/ }).click();
    await expect(page.locator(".stock-line")).toContainText("2 ширхэг");
  });

  test("the delivery estimate follows the shared delivery table", async ({ page }) => {
    await page.goto(GOBI);
    await page.locator("#delivery-area").selectOption("umnugovi");
    await expect(page.locator(".delivery-result")).toContainText("20,000₮");
    await page.locator("#delivery-area").selectOption("bayanzurkh");
    await expect(page.locator(".delivery-result")).toContainText("Үнэгүй");
  });

  test("the sold-out coat cannot be added", async ({ page }) => {
    await page.goto("/product/temeen-palto-nuudel");
    await expect(page.locator(".buy-add")).toBeDisabled();
    await expect(page.locator(".buy-add")).toHaveText("Дууссан");
  });

  test("is accessible, with the size guide drawer open too", async ({ page }) => {
    await page.goto(GOBI);
    await expectAccessible(page);
    await page.locator("[data-size-guide-open]").click();
    await expect(page.locator(".side-drawer")).toBeVisible();
    await expectAccessible(page);
    await page.keyboard.press("Escape");
    await expect(page.locator(".side-drawer")).toBeHidden();
  });
});

test.describe("cart and Voicollo's cart_value", () => {
  test("add, change, promo and remove keep cart_value in step (docs/03 §1.3)", async ({ page }) => {
    await page.goto(GOBI);
    expect((await voicolloState(page)).context).toEqual({ cart_value: 0 });
    await page.locator(".size-chip", { hasText: /^S$/ }).click();
    await page.locator(".buy-add").click();
    const drawer = page.locator(".cart-drawer");
    await expect(drawer).toBeVisible();
    await expect(drawer.locator("[data-testid=cart-value]")).toHaveText("389,000₮");
    await expect(page.locator(".bag-count")).toHaveText("1");
    await expect.poll(() => contextValue(page)).toBe(389000);
    // promo: 20% from 200,000₮
    await drawer.locator("input[id^=promo]").fill("tal20");
    await drawer.locator(".promo-form button[type=submit]").click();
    await expect(drawer.locator("[data-testid=cart-value]")).toHaveText("311,200₮");
    await expect.poll(() => contextValue(page)).toBe(311200);
    await drawer.locator(".promo-applied button").click();
    await expect(drawer.locator("[data-testid=cart-value]")).toHaveText("389,000₮");
    // expired and exhausted codes are refused with a reason
    await drawer.locator("input[id^=promo]").fill("WINTER2025");
    await drawer.locator(".promo-form button[type=submit]").click();
    await expect(drawer.locator(".field-msg")).toContainText("хугацаа дууссан");
    await drawer.locator("input[id^=promo]").fill("LIMITED");
    await drawer.locator(".promo-form button[type=submit]").click();
    await expect(drawer.locator(".field-msg")).toContainText("тоо дууссан");
    // quantity
    await drawer.locator(".stepper button").nth(1).click();
    await expect(drawer.locator("[data-testid=cart-value]")).toHaveText("778,000₮");
    await expect.poll(() => contextValue(page)).toBe(778000);
    // the drawer is a modal dialog: Escape closes it and returns focus
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    // the cart survives a full page load, and /cart is noindex
    await page.goto("/cart");
    await expect(page.locator("[data-testid=cart-value]")).toHaveText("778,000₮");
    await expect(page.locator('meta[name="googlebot"]')).toHaveAttribute("content", "noindex");
    await expect.poll(() => contextValue(page)).toBe(778000);
    await expectAccessible(page);
    await page.locator(".cart-line button", { hasText: "Хасах" }).click();
    await expect(page.locator(".cart-empty")).toBeVisible();
    await expect.poll(() => contextValue(page)).toBe(0);
  });

  test("cart writes refuse cross-site requests", async ({ request }) => {
    const response = await request.post("/api/cart/lines", {
      headers: { origin: "https://evil.example", "content-type": "application/json" },
      data: { variantId: 1001, qty: 1 },
    });
    expect(response.status()).toBe(403);
  });

  test("the phone's sticky add bar stays out of the widget lane", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto(GOBI);
    await voicolloState(page);
    await page.mouse.wheel(0, 1600);
    await expect(page.locator(".sticky-buy[data-visible]")).toBeVisible();
    const box = (await page.locator(".sticky-buy").boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(360 - 96 + 0.5);
  });
});

test.describe("the widget lane (docs/02 §5)", () => {
  test("the desktop buy box sticks only when it fits, ending above the lane", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(GOBI);
    await page.evaluate(() => window.scrollTo(0, 900));
    const buy = page.locator(".product-buy");
    await expect(buy).toHaveAttribute("data-sticky", "");
    const box = (await buy.boundingBox())!;
    expect(Math.round(box.y)).toBe(92);
    expect(box.y + box.height).toBeLessThanOrEqual(900 - 96);
    // Too short a window: the box stays in the page rather than pin part of itself out of reach.
    await page.setViewportSize({ width: 1280, height: 720 });
    await expect.poll(() => buy.getAttribute("data-sticky")).toBeNull();
  });

  test("the drawer's and the filter sheet's buttons stop short of the lane on phones", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto(GOBI);
    await page.locator(".size-chip", { hasText: /^S$/ }).click();
    await page.locator(".buy-add").click();
    const buttons = page.locator(".cart-drawer .cart-cta .btn");
    await expect(buttons).toHaveCount(2);
    // Measure where the drawer comes to rest, not mid-slide.
    await page
      .locator(".cart-drawer")
      .evaluate((el) => Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished)));
    for (const button of await buttons.all()) {
      const r = (await button.boundingBox())!;
      expect(r.x + r.width).toBeLessThanOrEqual(360 - 96 + 0.5);
    }
    await page.goto("/catalog/emegtei");
    await page.locator(".filter-open").click();
    const apply = page.locator(".filter-actions .btn").first();
    await expect(apply).toBeVisible();
    await page
      .locator(".filter-panel")
      .evaluate((el) => Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished)));
    const r = (await apply.boundingBox())!;
    expect(r.x + r.width).toBeLessThanOrEqual(360 - 96 + 0.5);
  });
});

test.describe("content and crawl control", () => {
  test("help centre: topics and 40 FAQ answers, with the policy facts", async ({ page }) => {
    await page.goto("/help");
    await expect(page.locator(".faq-item")).toHaveCount(40);
    await expect(page.locator(".topic-card")).toHaveCount(7);
    await page.goto("/help/khurgelt");
    await expect(page.locator("main")).toContainText("150,000₮");
    await expect(page.locator("main")).toContainText("14:00");
    await page.goto("/help/butsaalt");
    await expect(page.locator("main")).toContainText("14 хоногийн");
    await page.goto("/help/khemjee");
    await expect(page.locator(".size-chart table")).toHaveCount(5);
  });

  test("content pages render in both languages and stay accessible", async ({ page }) => {
    for (const path of [
      "/help",
      "/journal",
      "/journal/noolooroo-ugaakh",
      "/services",
      "/stores/tuv-delguur",
      "/about",
      "/legal/terms",
    ]) {
      await page.goto(path);
      await expect(page.locator("h1")).toBeVisible();
      await expectAccessible(page);
    }
    await page.goto("/help/khurgelt?lang=en");
    await expect(page.locator("h1")).toHaveText("Delivery");
  });

  test("robots.txt lets only VoicolloBot in (docs/03 §6.1)", async ({ request }) => {
    const text = await (await request.get("/robots.txt")).text();
    expect(text).toMatch(
      /^User-agent: VoicolloBot\nAllow: \/\nDisallow: \/cart\nDisallow: \/checkout\nDisallow: \/account\nDisallow: \/lab\nDisallow: \/admin\nDisallow: \/api\/\nCrawl-delay: 1\nSitemap: http:\/\/localhost:\d+\/sitemap\.xml\n\nUser-agent: \*\nDisallow: \/\n$/,
    );
  });

  test("the sitemap lists content and listed products in both languages", async ({ request }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml).toContain("/product/goviin-noolooran-tsamts</loc>");
    expect(xml).toContain("/product/goviin-noolooran-tsamts?lang=en</loc>");
    expect(xml).toContain("/help/butsaalt</loc>");
    expect(xml).toContain("/collections/esgii-ger</loc>");
    expect(xml).not.toContain("nuuts-turshiltyn-baraa");
    expect(xml).not.toContain("khos-suljmel-tsamts");
    expect(xml).not.toContain("/cart<");
  });

  test("home, catalog and product stay accessible in the night theme", async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: "dark", reducedMotion: "reduce" });
    const page = await context.newPage();
    for (const path of ["/", "/catalog/emegtei", GOBI]) {
      await page.goto(path);
      await expectAccessible(page);
    }
    await context.close();
  });
});
