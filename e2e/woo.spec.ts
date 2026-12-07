import { createHmac } from "node:crypto";
import { createServer, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";
import { expectAccessible, labLogin } from "./helpers";

/* docs/03 §2.3 through /lab/woo; the API's fields and paging are held to the contract in tests/unit/woo.test.ts. */

test.describe("WooCommerce mock (M3.3)", () => {
  test("/lab/woo makes read-only keys shown once, and the API answers with them", async ({ page }) => {
    await labLogin(page);
    await page.goto("/lab/woo");
    await expect(page.getByTestId("woo-shop")).toHaveText("http://localhost:3200");
    await Promise.all([page.waitForURL(/reveal=/), page.getByRole("button", { name: "Шинэ түлхүүр үүсгэх" }).click()]);
    const key = (await page.getByTestId("woo-key").textContent())!;
    const secret = (await page.getByTestId("woo-secret").textContent())!;
    expect(key).toMatch(/^ck_test_/);
    expect(secret).toMatch(/^cs_test_/);
    const authorization = `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}`;
    const res = await page.request.get("/wp-json/wc/v3/products?per_page=100&page=1&orderby=id&order=asc", {
      headers: { authorization },
    });
    expect(res.status()).toBe(200);
    expect(res.headers()["x-wp-total"]).toBe("70");
    expect((await page.request.get("/wp-json/wc/v3/products")).status()).toBe(401);
    await page.reload();
    await expect(page.getByTestId("woo-reveal")).toHaveCount(0);
    await expect(page.getByTestId("woo-keys-state")).toContainText(`••••${secret.slice(-4)}`);
    await expectAccessible(page);
  });

  test("a test webhook reaches Voicollo's address signed; with a wrong secret the signature fails", async ({
    page,
  }) => {
    const received: { headers: IncomingHttpHeaders; body: string }[] = [];
    const server = createServer((req, res) => {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        received.push({ headers: req.headers, body });
        res.writeHead(200).end("ok");
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/woocommerce/7`;
    const SECRET = "woo-hook-secret-e2e";
    const sign = (body: string) => createHmac("sha256", SECRET).update(body).digest("base64");
    await labLogin(page);
    try {
      await page.goto("/lab/woo");
      await page.fill("#woo-url", url);
      await page.fill("#woo-secret", SECRET);
      await Promise.all([page.waitForURL(/saved=webhook/), page.locator("form:has(#woo-url) button").click()]);

      await page.selectOption("#woo-topic", "product.updated");
      await Promise.all([page.waitForURL(/sent=/), page.getByRole("button", { name: "Илгээх" }).click()]);
      await expect(page.getByTestId("woo-sent")).toHaveAttribute("data-outcome", "sent");
      const good = received.at(-1)!;
      expect(good.headers["x-wc-webhook-topic"]).toBe("product.updated");
      expect(good.headers["x-wc-webhook-signature"]).toBe(sign(good.body));
      expect(JSON.parse(good.body)).toMatchObject({ id: 3, sku: "TAL-W-SW-003" });

      await page.locator("input[name=wrong_secret]").check();
      await Promise.all([page.waitForURL(/sent=/), page.getByRole("button", { name: "Илгээх" }).click()]);
      const bad = received.at(-1)!;
      expect(bad.headers["x-wc-webhook-signature"]).not.toBe(sign(bad.body));
      await expect(page.locator("#deliveries .outbox-item").first()).toHaveAttribute("data-signature", "wrong_secret");
      await expect(page.locator("#deliveries .outbox-item").nth(1)).toHaveAttribute("data-signature", "signed");
    } finally {
      await page.goto("/lab/woo");
      await page.fill("#woo-url", "");
      await page.locator("input[name=clear_secret]").check();
      await Promise.all([page.waitForURL(/saved=webhook/), page.locator("form:has(#woo-url) button").click()]);
      await new Promise((resolve) => server.close(resolve));
    }
  });

  test("the lab route refuses cross-site and anonymous posts, and a non-https webhook address", async ({
    page,
    request,
  }) => {
    const origin = "http://localhost:3200";
    expect(
      (await request.post("/api/lab/woo", { form: { action: "rotate_keys" }, headers: { origin } })).status(),
    ).toBe(401);
    expect(
      (
        await request.post("/api/lab/woo", {
          form: { action: "rotate_keys" },
          headers: { origin: "https://evil.example" },
        })
      ).status(),
    ).toBe(403);
    await labLogin(page);
    await page.goto("/lab/woo");
    await page.fill("#woo-url", "http://voicollo.example/woocommerce/7");
    await page.locator("form:has(#woo-url) button").click();
    await expect(page).toHaveURL(/error=url/);
  });
});
