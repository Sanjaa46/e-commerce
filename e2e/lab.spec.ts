import { expect, test } from "@playwright/test";
import { expectAccessible, labLogin } from "./helpers";

test.describe("/lab", () => {
  test("is behind the passcode", async ({ page }) => {
    await page.goto("/lab");
    await expect(page).toHaveURL(/\/lab\/login\?next=%2Flab/);
    await page.fill("#passcode", "wrong-passcode");
    await page.click("button[type=submit]");
    await expect(page.locator("#passcode-error")).toBeVisible();
    await labLogin(page);
    await expect(page.locator("h1")).toBeVisible();
  });

  test("never embeds the widget", async ({ page }) => {
    await labLogin(page);
    await expect(page.locator("script[data-key]")).toHaveCount(0);
    expect(await page.evaluate(() => "Voicollo" in window)).toBe(false);
  });

  test("shows why the widget is missing when there is no key", async ({ page }) => {
    await labLogin(page);
    await page.selectOption("#widget_mode", "auto");
    await Promise.all([page.waitForURL(/saved=1/), page.click("form[action='/api/lab/settings'] button[type=submit]")]);
    await expect(page.locator("[data-testid=widget-reason]")).toHaveAttribute("data-reason", "no_key");
    // the storefront then renders no widget at all
    await page.goto("/");
    await expect(page.locator("script[data-key]")).toHaveCount(0);
    // back to the stub for the other tests
    await page.goto("/lab");
    await page.selectOption("#widget_mode", "stub");
    await Promise.all([page.waitForURL(/saved=1/), page.click("form[action='/api/lab/settings'] button[type=submit]")]);
    await expect(page.locator("[data-testid=widget-status]")).toHaveAttribute("data-state", "on");
  });

  test("records the context the storefront sent", async ({ page }) => {
    await page.goto("/");
    await page.waitForFunction(() => Boolean((window as unknown as { Voicollo?: unknown }).Voicollo));
    await page.waitForTimeout(500);
    await labLogin(page);
    await expect(page.locator("[data-testid=last-context]")).toContainText("cart_value 0₮");
  });

  test("resets the data in one click", async ({ page }) => {
    await labLogin(page);
    await page.goto("/lab/reset");
    await Promise.all([page.waitForURL(/reset=done/), page.click("[data-testid=reset-data]")]);
    await expect(page.getByTestId("reset-done")).toContainText("70");
  });

  test("lab API routes refuse cross-site and unauthenticated posts", async ({ request }) => {
    const crossSite = await request.post("/api/lab/reset", { headers: { origin: "https://evil.example" } });
    expect(crossSite.status()).toBe(403);
    const anonymous = await request.post("/api/lab/reset", { headers: { origin: "http://localhost:3200" } });
    expect(anonymous.status()).toBe(401);
  });

  test("console pages are accessible", async ({ page }) => {
    await page.goto("/lab/login");
    await expectAccessible(page);
    await labLogin(page);
    await expectAccessible(page);
    for (const path of ["/lab/glyphs", "/lab/scenarios", "/lab/analytics", "/lab/reset"]) {
      await page.goto(path);
      await expectAccessible(page);
    }
  });
});
