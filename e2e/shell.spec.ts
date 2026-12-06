import { expect, test } from "@playwright/test";
import { expectAccessible, voicolloState } from "./helpers";

test.describe("storefront shell", () => {
  test("renders Mongolian by default, server-side, with the test ribbon", async ({ page, request }) => {
    const html = await (await request.get("/")).text();
    expect(html).toContain('<html lang="mn"');
    expect(html).toContain("Өвлийн");
    expect(html).toContain("ТУРШИЛТ");
    await page.goto("/");
    await expect(page.locator("h1")).toContainText("Өвлийн");
  });

  test("puts metadata in <head> for every user agent (the widget reads it at boot)", async ({ request }) => {
    const html = await (
      await request.get("/", { headers: { "user-agent": "Mozilla/5.0 Chrome/131.0 Safari/537.36" } })
    ).text();
    const head = html.slice(0, html.indexOf("</head>"));
    expect(head).toMatch(/<meta name="description" content="[^"]+"/);
    expect(head).toContain('<meta property="og:site_name" content="ТАЛ"');
  });

  test("switches language by ?lang=en without changing the path, and remembers it", async ({ page, context }) => {
    await page.goto("/?lang=en");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("h1")).toContainText("Winter");
    const cookies = await context.cookies();
    expect(cookies.find((c) => c.name === "tal_lang")?.value).toBe("en");
    // a plain link keeps English from the cookie; internal links carry ?lang=en
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator(".site-nav a").first()).toHaveAttribute("href", /lang=en/);
    // and back to Mongolian with the switch
    await page.locator(".announce a[hreflang=mn]").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "mn");
    expect(new URL(page.url()).pathname).toBe("/");
  });

  test("theme follows the system and the toggle overrides it", async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: "dark" });
    const page = await context.newPage();
    await page.goto("/");
    const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(await background()).toBe("rgb(21, 20, 27)"); // «Шөнийн тал» felt #15141B
    await page.locator(".announce .theme-toggle").click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(await background()).toBe("rgb(243, 237, 227)"); // «Өдрийн тал» felt #F3EDE3
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await context.close();
  });

  test("unknown paths answer 404 with the storefront's own page", async ({ page }) => {
    const response = await page.goto("/no-such-page");
    expect(response?.status()).toBe(404);
    await expect(page.locator("h1")).toContainText("олдсонгүй");
  });

  for (const width of [360, 768, 1024, 1280, 1600]) {
    test(`no sideways scroll at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }

  test("is accessible in both themes", async ({ browser }) => {
    for (const colorScheme of ["light", "dark"] as const) {
      const context = await browser.newContext({ colorScheme, reducedMotion: "reduce" });
      const page = await context.newPage();
      await page.goto("/");
      await expectAccessible(page);
      await page.goto("/no-such-page");
      await expectAccessible(page);
      await context.close();
    }
  });

  test("keyboard: the skip link is first and lands on main", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    await expect(page.locator(".skip-link")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("main#main")).toBeFocused();
  });

  test("reduced motion shows the headline without transforms", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto("/");
    await page.waitForTimeout(400);
    const word = page.locator(".hero-word").first();
    expect(await word.evaluate((el) => getComputedStyle(el).transform)).toBe("none");
    expect(Number(await word.evaluate((el) => getComputedStyle(el).opacity))).toBe(1);
    await context.close();
  });
});

test.describe("Voicollo widget (local stub)", () => {
  test("loads from the layout and receives cart_value 0 after voicollo:ready", async ({ page }) => {
    await page.goto("/");
    const script = page.locator('script[data-key="pk_stub_local"]');
    await expect(script).toHaveCount(1);
    const state = await voicolloState(page);
    expect(state.context).toEqual({ cart_value: 0 });
  });

  for (const corner of ["right", "left"] as const) {
    test(`site UI stays out of the 96 × 96 lane (${corner} corner)`, async ({ page }) => {
      if (corner === "left")
        await page.addInitScript(() => document.documentElement.setAttribute("data-widget-corner", "left"));
      for (const width of [360, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto("/");
        await voicolloState(page);
        const intruders = await page.evaluate((side) => {
          const lane = 96;
          const x0 = side === "right" ? innerWidth - lane : 0;
          const found: string[] = [];
          for (let x = x0 + 4; x < x0 + lane; x += 12) {
            for (let y = innerHeight - lane + 4; y < innerHeight; y += 12) {
              for (const el of document.elementsFromPoint(x, y)) {
                if (el.closest("#voicollo-stub")) continue;
                const style = getComputedStyle(el);
                if ((style.position === "fixed" || style.position === "sticky") && el !== document.documentElement) {
                  found.push(el.tagName + "." + el.className);
                }
              }
            }
          }
          return [...new Set(found)];
        }, corner);
        expect(intruders).toEqual([]);
      }
    });
  }
});
