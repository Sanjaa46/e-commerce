import { expect, test } from "@playwright/test";
import { expectAccessible, labLogin } from "./helpers";

/* docs/03 §4 over HTTP and through /lab/tool-calls; each tool's answers are held to the contract in tests/unit/tools.test.ts. */

test.describe("tools API (M3.4)", () => {
  test("a token made in /lab (shown once) opens the tools, and every call shows in /lab/tool-calls", async ({
    page,
  }) => {
    await labLogin(page);
    await page.goto("/lab/tool-calls");
    await expect(page.getByTestId("tools-base")).toHaveText("http://localhost:3200/api/tools/v1");
    await Promise.all([page.waitForURL(/reveal=/), page.getByRole("button", { name: "Шинэ токен үүсгэх" }).click()]);
    const token = (await page.getByTestId("tools-token").textContent())!;
    expect(token).toMatch(/^tools_/);
    const authorization = `Bearer ${token}`;

    const status = await page.request.get("/api/tools/v1/orders/TAL-10023", { headers: { authorization } });
    expect(status.status()).toBe(200);
    expect(await status.json()).toMatchObject({ order_number: "TAL-10023", status: "Илгээсэн" });
    const moved = await page.request.get("/api/tools/v1/orders/TAL-MOVED", {
      headers: { authorization },
      maxRedirects: 0,
    });
    expect(moved.status()).toBe(302);
    const promo = await page.request.post("/api/tools/v1/promo/validate", {
      headers: { authorization },
      data: { code: "WELCOME10", total_mnt: 350000 },
    });
    expect(await promo.json()).toMatchObject({ valid: true, discount_mnt: 35000 });
    expect((await page.request.get("/api/tools/v1/stores")).status()).toBe(401);

    await page.reload();
    await expect(page.getByTestId("tools-token")).toHaveCount(0);
    await expect(
      page.locator(".outbox-item[data-tool=get_site_order_status][data-status='200']").first(),
    ).toBeVisible();
    await expect(page.locator(".outbox-item[data-tool=get_stores][data-status='401']").first()).toBeVisible();
    await expect(page.locator(".outbox-item[data-tool=check_promo_code]").first()).toContainText("WELCOME10");
    await expectAccessible(page);
  });

  test("the lab token route refuses cross-site and anonymous posts", async ({ request }) => {
    const origin = "http://localhost:3200";
    expect((await request.post("/api/lab/tools", { headers: { origin } })).status()).toBe(401);
    expect((await request.post("/api/lab/tools", { headers: { origin: "https://evil.example" } })).status()).toBe(403);
  });
});
