import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";
import { findOperation, requestViolations, validate } from "../tests/helpers/openapi";
import { expectAccessible, freshPhone, labLogin } from "./helpers";

/*
 * docs/03 §9 end to end. The body is held to Voicollo's CustomerCreate
 * (docs/voicollo-public-api.json, D-071); tests/unit/public-api.test.ts covers the rest of the client.
 */

test("with the /lab switch on, signup also creates the customer in Voicollo", async ({ page, browser }) => {
  const received: { url: string; headers: Record<string, unknown>; body: Record<string, unknown> }[] = [];
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      received.push({ url: req.url!, headers: req.headers, body: raw ? JSON.parse(raw) : {} });
      res
        .writeHead(201, { "content-type": "application/json" })
        .end('{"id":"0b6c1f7e-2a3d-4c5b-8e9f-a0b1c2d3e4f5","marketing_opt_out":false}');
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
      body: {
        display_name: "Чатын Туршилт",
        phone,
        email: `chat.${phone}@example.mn`,
        tags: ["marketing-consent"],
        attributes: { marketing_consent: true },
      },
    });
    expect(validate("CustomerCreate", received[0]!.body)).toEqual([]);
    const attributes = received[0]!.body.attributes as Record<string, unknown>;
    expect(String(attributes.external_id)).toMatch(/^cust_[0-9A-Z]{14}$/);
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

test("/admin/sync sends the FAQ as FaqItemIn and shows Voicollo's counts and row errors, or why it refused (D-071)", async ({
  page,
}) => {
  const received: { method: string; url: string; body: unknown }[] = [];
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body: unknown = raw ? JSON.parse(raw) : null;
      received.push({ method: req.method!, url: req.url!, body });
      const found = findOperation(req.method!, req.url!);
      const json = (status: number, payload: unknown, type = "application/json") =>
        res.writeHead(status, { "content-type": type }).end(JSON.stringify(payload));
      if (!found) return json(404, { status: 404, code: "not_found" }, "application/problem+json");
      const violations = requestViolations(found, body);
      if (violations.length) return json(422, { detail: violations });
      if (found.route === "/public-api/v1/products/bulk")
        return json(
          403,
          { status: 403, code: "insufficient_scope", title: "Forbidden", detail: "This key cannot write the catalog." },
          "application/problem+json",
        );
      const items = (body as { items: { question: string }[] }).items;
      const results = items.map((item, index) =>
        index === 3
          ? {
              index,
              key: item.question,
              action: "error",
              error_code: "faq_import_row_question_too_long",
              error_params: { max: 500 },
            }
          : { index, key: item.question, action: "created", error_code: null, error_params: null },
      );
      return json(200, { created: items.length - 1, updated: 0, unchanged: 0, errors: 1, results });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  await labLogin(page);
  await page.goto("/lab/voicollo");
  await page.fill("#api_url", base);
  await page.fill("#api_key", "cb_e2e_sync_0123456789");
  await Promise.all([page.waitForURL(/saved=settings/), page.locator("form:has(#api_key) button").click()]);
  try {
    await page.goto("/admin/sync");
    await Promise.all([page.waitForURL(/result=/), page.getByRole("button", { name: "FAQ илгээх" }).click()]);
    const faq = received.at(-1)!;
    expect([faq.method, faq.url]).toEqual(["PUT", "/public-api/v1/faq"]);
    expect(validate("FaqBulkIn", faq.body)).toEqual([]);
    expect((faq.body as { items: unknown[] }).items).toHaveLength(80);
    const result = page.getByTestId("sync-result");
    await expect(result).toHaveAttribute("data-kind", "faq");
    await expect(result.locator(".outbox-item").first()).toHaveAttribute("data-status", "200");
    await expect(result.getByTestId("sync-totals")).toHaveText("Шинэ 79, шинэчилсэн 0, өөрчлөлтгүй 0, алдаатай 1.");
    await expect(result.getByTestId("sync-failed-rows")).toContainText("faq_import_row_question_too_long · max=500");

    await page.goto("/admin/sync");
    await Promise.all([page.waitForURL(/result=/), page.getByRole("button", { name: "Бүх каталог илгээх" }).click()]);
    expect(received.at(-1)).toMatchObject({ method: "POST", url: "/public-api/v1/products/bulk" });
    await expect(page.getByTestId("sync-result").locator(".outbox-item")).toHaveCount(1);
    await expect(page.getByTestId("sync-reason")).toHaveText("insufficient_scope: This key cannot write the catalog.");
    await expect(page.locator("section[aria-labelledby=calls-title]")).toContainText(
      "insufficient_scope: This key cannot write the catalog.",
    );
    await expectAccessible(page);
  } finally {
    await page.goto("/lab/voicollo");
    await page.fill("#api_url", "");
    await page.locator("input[name=clear_api_key]").check();
    await Promise.all([page.waitForURL(/saved=settings/), page.locator("form:has(#api_key) button").click()]);
    await new Promise((resolve) => server.close(resolve));
  }
});
