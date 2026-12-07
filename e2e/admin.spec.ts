import { expect, test, type Page } from "@playwright/test";
import { addToBag, expectAccessible, GOBI, guestOrder, labLogin } from "./helpers";

/* The mock back office (docs/01 §6, docs/03 §2–§3); its logic is held to the contract in tests/unit/admin.test.ts. */

async function stockOf(page: Page, sku: string): Promise<number> {
  const all = (await (await page.request.get("/feeds/stock.json")).json()) as { sku: string; stock: number }[];
  return all.find((s) => s.sku === sku)!.stock;
}

test.describe("/admin (M3.7)", () => {
  test("is behind the lab passcode, and its pages are accessible", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/lab\/login\?next=%2Fadmin$/);
    await labLogin(page);
    for (const path of [
      "/admin",
      "/admin/products",
      "/admin/products/7",
      "/admin/orders",
      "/admin/sync",
      "/admin/export",
    ]) {
      await page.goto(path);
      await expect(page.locator("h1")).toBeVisible();
      await expectAccessible(page);
    }
    await expect(page.locator("script[data-key]")).toHaveCount(0);
  });

  test("a price edit shows on the storefront and in the feed at once; the webhook outcome is shown", async ({
    page,
  }) => {
    await labLogin(page);
    await page.goto("/admin/products/7");
    const original = await page.inputValue("#price");
    try {
      await page.fill("#price", "277000");
      await page.fill("#compare_at", "299000");
      await Promise.all([page.waitForURL(/saved=1/), page.getByRole("button", { name: "Хадгалах" }).click()]);
      // No webhook address is set in tests, so the page says it was not sent.
      await expect(page.getByTestId("admin-flash")).toHaveAttribute("data-hook", "no_url");
      const feed = (await (await page.request.get("/feeds/products.json")).json()) as {
        products: Record<string, unknown>[];
      };
      expect(feed.products.find((p) => p.sku === "TAL-W-SW-007")).toMatchObject({
        price_mnt: 277000,
        compare_at_price_mnt: 299000,
      });
      await page.goto("/product/temeenii-noosn-tsamts");
      await expect(page.locator(".buybox")).toContainText("277,000₮");
      await page.goto("/admin/products/7");
      await page.fill("#compare_at", "200000");
      await page.getByRole("button", { name: "Хадгалах" }).click();
      await expect(page).toHaveURL(/error=compare_at/);
    } finally {
      await page.goto("/admin/products/7");
      await page.fill("#price", original);
      await page.fill("#compare_at", "");
      await Promise.all([page.waitForURL(/saved=1/), page.getByRole("button", { name: "Хадгалах" }).click()]);
    }
  });

  test("cancelling a site order puts its stock back", async ({ page }) => {
    const before = await stockOf(page, "TAL-W-SW-003-CAM-S");
    await addToBag(page, GOBI, "S");
    const { number } = await guestOrder(page, "cod");
    expect(await stockOf(page, "TAL-W-SW-003-CAM-S")).toBe(before - 1);
    await labLogin(page);
    await page.goto(`/admin/orders/${number}`);
    await page.selectOption("#order-status", "cancelled");
    await Promise.all([page.waitForURL(/saved=1/), page.getByRole("button", { name: "Өөрчлөх" }).click()]);
    await expect(page.getByTestId("admin-flash")).toContainText("1");
    await expect(page.getByTestId("admin-order-status")).toHaveText("Цуцлагдсан");
    expect(await stockOf(page, "TAL-W-SW-003-CAM-S")).toBe(before);
    await page.goto("/lab/outbox");
    await expect(page.locator(".outbox-item[data-kind=admin_status]", { hasText: number }).first()).toContainText(
      "цуцлагдлаа",
    );
  });

  test("a chat order from a webhook appears; moving it on needs the public API (not set here)", async ({ page }) => {
    await labLogin(page);
    await page.goto("/lab/webhooks");
    await page.fill("#webhook-secret", "whsec_admin_e2e_0123456789");
    await Promise.all([page.waitForURL(/saved=secret/), page.locator("form:has(#webhook-secret) button").click()]);
    try {
      await page.selectOption("#test-type", "order.created");
      await Promise.all([page.waitForURL(/tested=200/), page.getByRole("button", { name: "Илгээх" }).click()]);
      await page.goto("/admin/voicollo-orders");
      const row = page.locator(".outbox-item", { hasText: "CB-10001" }).first();
      await expect(row).toBeVisible();
      await Promise.all([page.waitForURL(/patched=/), row.getByRole("button", { name: "Voicollo-д илгээх" }).click()]);
      await expect(page.getByTestId("admin-flash")).toHaveAttribute("data-status", "no_api_url");
    } finally {
      await page.goto("/lab/webhooks");
      await page.locator("input[name=clear]").check();
      await Promise.all([page.waitForURL(/saved=secret/), page.locator("form:has(#webhook-secret) button").click()]);
    }
  });

  test("the export files download behind the passcode; sync says what is missing", async ({ page, request }) => {
    const anonymous = await request.get("/admin/export/tal-catalog.csv", { maxRedirects: 0 });
    expect([307, 308, 302]).toContain(anonymous.status());
    await labLogin(page);
    for (const [file, type] of [
      ["tal-catalog.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
      ["tal-catalog.csv", "text/csv; charset=utf-8"],
      ["tal-stock-only.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
      ["tal-with-errors.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
      ["tal-google-sheet.csv", "text/csv; charset=utf-8"],
    ]) {
      const res = await page.request.get(`/admin/export/${file}`);
      expect(res.status(), file).toBe(200);
      expect(res.headers()["content-type"], file).toBe(type);
      expect(res.headers()["content-disposition"], file).toBe(`attachment; filename="${file}"`);
    }
    await page.goto("/admin/sync");
    await expect(page.getByTestId("sync-not-ready")).toBeVisible();
    await Promise.all([page.waitForURL(/result=/), page.getByRole("button", { name: "Бүх каталог илгээх" }).click()]);
    await expect(page.getByTestId("sync-result").locator(".outbox-item").first()).toHaveAttribute(
      "data-status",
      "no_api_url",
    );
  });

  test("admin writes refuse cross-site and anonymous posts", async ({ request }) => {
    const origin = "http://localhost:3200";
    for (const path of ["/api/admin/products/7", "/api/admin/orders/cancel-expired", "/api/admin/sync"]) {
      expect((await request.post(path, { form: { action: "save" }, headers: { origin } })).status(), path).toBe(401);
      expect(
        (await request.post(path, { form: { action: "save" }, headers: { origin: "https://evil.example" } })).status(),
        path,
      ).toBe(403);
    }
  });
});
