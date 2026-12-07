import { expect, test } from "@playwright/test";
import { expectAccessible, labLogin } from "./helpers";

/* docs/03 §5 and §8 through /lab; signatures, repeats and mirrors are held to the contract in tests/unit/webhooks.test.ts. */

test.describe("webhooks from Voicollo and the SMS gateway (M3.5)", () => {
  test("signed test events go through the receiver; a wrong signature is refused; handoffs and ratings show", async ({
    page,
  }) => {
    await labLogin(page);
    await page.goto("/lab/webhooks");
    await expect(page.getByTestId("webhook-address")).toHaveText("http://localhost:3200/api/voicollo/webhook");
    const send = async (type: string, wrong = false) => {
      await page.selectOption("#test-type", type);
      await page.locator("input[name=wrong]").setChecked(wrong);
      await Promise.all([page.waitForURL(/tested=/), page.getByRole("button", { name: "Илгээх" }).click()]);
      return page.getByTestId("webhook-tested").getAttribute("data-status");
    };
    expect(await send("order.created")).toBe("no_secret");
    await page.fill("#webhook-secret", "whsec_e2e_0123456789abcdef");
    await Promise.all([page.waitForURL(/saved=secret/), page.locator("form:has(#webhook-secret) button").click()]);
    try {
      expect(await send("order.created")).toBe("200");
      await expect(page.getByTestId("mirror-order").first()).toContainText("CB-10001");
      expect(await send("order.created", true)).toBe("401");
      await expect(page.locator("#events .outbox-item").first()).toHaveAttribute("data-signature", "invalid");
      expect(await send("conversation.handoff")).toBe("200");
      await expect(page.getByTestId("handoff-banner").first()).toContainText("Voicollo хүн хүсэж байна");
      expect(await send("csat.submitted")).toBe("200");
      await expect(page.getByTestId("csat").first()).toContainText("5");
      expect(await send("customer.updated")).toBe("200");
      await expect(page.getByTestId("mirror-customer").first()).toContainText("сайтын бүртгэлтэй холбосон");

      await page.locator("input[name=mode][value='500']").check();
      await Promise.all([page.waitForURL(/saved=inject/), page.locator("form:has(input[name=mode]) button").click()]);
      expect(await send("order.paid")).toBe("500");
      await expectAccessible(page);
    } finally {
      await page.goto("/lab/webhooks");
      await page.locator("input[name=mode][value='']").check();
      await Promise.all([page.waitForURL(/saved=inject/), page.locator("form:has(input[name=mode]) button").click()]);
      await page.locator("input[name=clear]").check();
      await Promise.all([page.waitForURL(/saved=secret/), page.locator("form:has(#webhook-secret) button").click()]);
    }
    expect((await page.request.post("/api/voicollo/webhook", { data: { id: "x" } })).status()).toBe(401);
  });

  test("the SMS gateway key is made in /lab/outbox (shown once) and texts land in the outbox", async ({ page }) => {
    await labLogin(page);
    await page.goto("/lab/outbox");
    await expect(page.getByTestId("sms-gateway")).toContainText(
      "http://localhost:3200/api/mock-sms?to={to}&text={text}",
    );
    await Promise.all([page.waitForURL(/reveal=/), page.getByRole("button", { name: "Шинэ түлхүүр үүсгэх" }).click()]);
    const key = (await page.getByTestId("sms-key").textContent())!;
    const text = "ТАЛ: таны CB-10001 захиалга илгээгдлээ.";
    const ok = await page.request.get(`/api/mock-sms?to=99001111&text=${encodeURIComponent(text)}`, {
      headers: { "x-sms-key": key },
    });
    expect(ok.status()).toBe(200);
    expect((await page.request.get("/api/mock-sms?to=99001111&text=x")).status()).toBe(401);
    await page.reload();
    await expect(page.getByTestId("sms-key")).toHaveCount(0);
    await expect(page.locator(".outbox-item[data-kind=voicollo_gateway]").first()).toContainText(text);
    await expectAccessible(page);
  });

  test("lab routes refuse cross-site and anonymous posts", async ({ request }) => {
    const origin = "http://localhost:3200";
    for (const path of ["/api/lab/webhooks", "/api/lab/sms"]) {
      expect((await request.post(path, { form: { action: "inject", mode: "" }, headers: { origin } })).status()).toBe(
        401,
      );
      expect(
        (
          await request.post(path, {
            form: { action: "inject", mode: "" },
            headers: { origin: "https://evil.example" },
          })
        ).status(),
      ).toBe(403);
    }
  });
});
