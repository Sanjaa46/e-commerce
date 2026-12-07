import { expect, test } from "@playwright/test";
import { addToBag, expectAccessible, loginAs, SCARF } from "./helpers";

/*
 * Playbook S-09 (M5): axe clean on every storefront template, in the day and the night
 * theme, and in English. The flows themselves (checkout, payments, account, console)
 * check their own pages in their specs; this sweep makes sure no template is missed.
 */
const TEMPLATES = [
  "/",
  "/catalog/emegtei",
  "/catalog/emegtei/tsamts",
  "/collections/esgii-ger",
  "/sale",
  "/new",
  "/search?q=oroolt",
  "/search?q=zzzz-nothing",
  "/product/goviin-noolooran-tsamts",
  "/product/belgiin-kart",
  "/cart",
  "/login",
  "/signup",
  "/forgot-password",
  "/order/track",
  "/help",
  "/help/khemjee",
  "/journal",
  "/journal/tsagaan-sariin-belgiin-zovlomj",
  "/stores",
  "/stores/zaisan",
  "/services",
  "/services/khuviin-stailing",
  "/about",
  "/contact",
  "/legal/terms",
  "/legal/privacy",
  "/no-such-page",
];

test.describe("every storefront template is accessible (S-09)", () => {
  for (const path of TEMPLATES) {
    test(`${path} — day and night`, async ({ page, browser }) => {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(path === "/no-such-page" ? 404 : 200);
      await expectAccessible(page);
      // The night theme as a visitor gets it: the system's dark scheme, no transitions mid-check.
      const night = await browser.newContext({ colorScheme: "dark", reducedMotion: "reduce" });
      const dark = await night.newPage();
      await dark.goto(path);
      await expectAccessible(dark);
      await night.close();
    });
  }

  test("in English too", async ({ page }) => {
    for (const path of [
      "/?lang=en",
      "/product/goviin-noolooran-tsamts?lang=en",
      "/help/butsaalt?lang=en",
      "/stores?lang=en",
    ]) {
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
      await expectAccessible(page);
    }
    await page.goto("/?lang=mn");
  });

  test("a full cart and the account area, logged in", async ({ page }) => {
    await addToBag(page, SCARF, null);
    await page.goto("/cart");
    await expectAccessible(page);
    await loginAs(page, "Батболд");
    for (const path of ["/account", "/account/orders", "/account/addresses", "/account/profile", "/account/wishlist"]) {
      await page.goto(path);
      await expectAccessible(page);
    }
  });
});
