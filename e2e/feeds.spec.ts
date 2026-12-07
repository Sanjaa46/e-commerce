import { expect, test } from "@playwright/test";
import { expectAccessible, labLogin } from "./helpers";

/* docs/03 §2.2 over real HTTP; the formats themselves are held to the contract in tests/unit/feeds.test.ts. */

test.describe("product feeds (M3.2)", () => {
  test("answer over HTTP with their content types, never cached", async ({ request }) => {
    const expected: [string, string][] = [
      ["/feeds/products.json", "application/json; charset=utf-8"],
      ["/feeds/merchant.xml", "application/rss+xml; charset=utf-8"],
      ["/feeds/products.atom", "application/atom+xml; charset=utf-8"],
      ["/feeds/products.csv", "text/csv; charset=utf-8"],
      ["/feeds/products.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
      ["/feeds/stock.json", "application/json; charset=utf-8"],
    ];
    for (const [path, type] of expected) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(200);
      expect(response.headers()["content-type"], path).toBe(type);
      expect(response.headers()["cache-control"], path).toBe("no-store");
    }
    expect((await request.get("/feeds/private/products.json")).status()).toBe(401);
  });

  test("/lab/feeds makes a private-feed token shown once, and the feed accepts it", async ({ page }) => {
    await labLogin(page);
    await page.goto("/lab/feeds");
    await expectAccessible(page);
    await Promise.all([page.waitForURL(/reveal=/), page.getByRole("button", { name: "Шинэ токен үүсгэх" }).click()]);
    const token = (await page.getByTestId("feed-token").textContent())!;
    expect(token).toMatch(/^feed_[\w-]{32}$/);
    expect(page.url()).not.toContain(token);
    const feed = await page.request.get("/feeds/private/products.json", { headers: { "x-feed-token": token } });
    expect(feed.status()).toBe(200);
    // Shown once: a reload keeps only its last characters.
    await page.reload();
    await expect(page.getByTestId("feed-token")).toHaveCount(0);
    await expect(page.getByTestId("feed-token-state")).toContainText(`••••${token.slice(-4)}`);
    await expect(
      page.locator('.lab-feed[data-path="/feeds/private/products.json"] [data-testid=feed-last-read]'),
    ).toContainText("200");
  });

  test("breaking the main feed from /lab, then mending it", async ({ page }) => {
    await labLogin(page);
    await page.goto("/lab/feeds");
    const save = () =>
      Promise.all([page.waitForURL(/saved=break/), page.locator("form:has(input[name=mode]) button").click()]);
    await page.locator("input[name=mode][value=html]").check();
    await save();
    try {
      const broken = await page.request.get("/feeds/products.json");
      expect(broken.status()).toBe(200);
      expect(broken.headers()["content-type"]).toBe("text/html; charset=utf-8");
      await expect(page.locator(".lab-broken")).toContainText("HTML");
    } finally {
      await page.locator("input[name=mode][value='']").check();
      await save();
    }
    expect((await page.request.get("/feeds/products.json")).headers()["content-type"]).toBe(
      "application/json; charset=utf-8",
    );
  });

  test("the lab feed route refuses cross-site and anonymous posts", async ({ request }) => {
    const origin = "http://localhost:3200";
    expect((await request.post("/api/lab/feeds", { form: { action: "rotate" }, headers: { origin } })).status()).toBe(
      401,
    );
    expect(
      (
        await request.post("/api/lab/feeds", {
          form: { action: "rotate" },
          headers: { origin: "https://evil.example" },
        })
      ).status(),
    ).toBe(403);
  });
});
