import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";
import { freshPhone, labLogin } from "./helpers";

/* docs/03 §9 end to end; the client's requests are held to the contract in tests/unit/public-api.test.ts. */

test("with the /lab switch on, signup also creates the customer in Voicollo", async ({ page, browser }) => {
  const received: { url: string; headers: Record<string, unknown>; body: Record<string, unknown> }[] = [];
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      received.push({ url: req.url!, headers: req.headers, body: raw ? JSON.parse(raw) : {} });
      res.writeHead(201, { "content-type": "application/json" }).end('{"id":"cus_e2e"}');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const KEY = "cb_e2e_key_0123456789";

  await labLogin(page);
  await page.goto("/lab/voicollo");
  await page.fill("#api_url", base);
  await page.fill("#api_key", KEY);
  await Promise.all([page.waitForURL(/saved=settings/), page.locator("form:has(#api_key) button").click()]);
  await page.locator("input[name=signup_customers]").check();
  await Promise.all([
    page.waitForURL(/saved=signup/),
    page.locator("form:has(input[name=signup_customers]) button").click(),
  ]);
  try {
    const visitor = await browser.newContext();
    const signup = await visitor.newPage();
    const phone = freshPhone();
    await signup.goto("/signup");
    await signup.fill("#f-name", "Чатын Туршилт");
    await signup.fill("#f-phone", phone);
    await signup.fill("#f-email", `chat.${phone}@example.mn`);
    await signup.fill("#f-password", "Tal-signup-2026");
    await signup.locator("input[name=marketing]").check();
    await signup.getByRole("button", { name: "Бүртгүүлэх" }).click();
    await expect(signup).toHaveURL(/\/account\?welcome=1$/);
    await visitor.close();

    await expect.poll(() => received.length).toBe(1);
    expect(received[0]).toMatchObject({
      url: "/public-api/v1/customers",
      headers: { authorization: `Bearer ${KEY}` },
      body: { name: "Чатын Туршилт", phone, email: `chat.${phone}@example.mn`, marketing_consent: true },
    });
    expect(String(received[0]!.body.external_id)).toMatch(/^cust_[0-9A-Z]{14}$/);
    await page.goto("/lab/voicollo");
    await expect(page.getByTestId("api-calls")).toContainText("public_api.customer");
    await expect(page.getByTestId("api-state")).toHaveAttribute("data-ok", "true");
    expect(await page.content()).not.toContain(KEY);
  } finally {
    await page.goto("/lab/voicollo");
    await page.locator("input[name=signup_customers]").uncheck();
    await Promise.all([
      page.waitForURL(/saved=signup/),
      page.locator("form:has(input[name=signup_customers]) button").click(),
    ]);
    await page.fill("#api_url", "");
    await page.locator("input[name=clear_api_key]").check();
    await Promise.all([page.waitForURL(/saved=settings/), page.locator("form:has(#api_key) button").click()]);
    await new Promise((resolve) => server.close(resolve));
  }
});
