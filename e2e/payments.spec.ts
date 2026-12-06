import { expect, test, type Browser, type Page } from "@playwright/test";
import { addToBag, expectAccessible, guestOrder, labLogin, loginAs, memberOrder, SCARF } from "./helpers";

/*
 * Orders here buy the scarf, whose stock is untracked, so the suite never sells out.
 *
 * The mock gateway (docs/02 §10.6, build prompt M2): every method completes for a
 * guest and for a logged-in customer, a declined card recovers, 3-D Secure asks for
 * its code, a held card and QPay settle from /lab, and the tracker finds an order by
 * number and phone.
 */

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function payByCard(page: Page, last4: "4242" | "0002" | "3220" | "9995") {
  await page.locator(".test-card", { hasText: last4 }).getByRole("button").click();
  await expect(page.locator("#f-cardNumber")).not.toHaveValue("");
  await page.locator(".card-form button[type=submit]").click();
}

/** The shop's side, in a browser of its own: /lab/payments → the order's row. */
async function settleInLab(browser: Browser, number: string, action: "Төлсөн болгох" | "Амжилтгүй болгох") {
  const context = await browser.newContext();
  const lab = await context.newPage();
  await labLogin(lab);
  await lab.goto("/lab/payments");
  const row = lab.locator(`.lab-pay[data-number="${number}"]`);
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: action }).click();
  await expect(lab.locator(".lab-flash")).toBeVisible();
  await expect(lab.locator(`.lab-pay[data-number="${number}"]`)).toHaveCount(0);
  return { context, lab };
}

test.describe("payments (M2.4)", () => {
  test("a guest switches from QPay to a card; a declined card recovers with 4242", async ({ page, browser }) => {
    await addToBag(page, SCARF, null);
    const { number } = await guestOrder(page, "qpay", "guest.card@example.mn");
    await expect(page.locator(".pay-method[aria-current]")).toHaveText(/QPay/);
    await page.locator(".pay-methods").getByRole("button", { name: "Карт" }).click();
    await expect(page.locator(".pay-method[aria-current]")).toHaveText(/Карт/);
    await expectAccessible(page);

    // Field checks first: not a card number, then a valid number that is not a test card.
    await page.fill("#f-cardNumber", "1234 5678");
    await page.fill("#f-expiry", "01/20");
    await page.locator(".card-form button[type=submit]").click();
    await expect(page.locator("#f-cardNumber-error")).toContainText("Картын дугаар буруу");
    await expect(page.locator("#f-expiry-error")).toBeVisible();
    await expect(page.locator("#f-cvc-error")).toBeVisible();
    await expect(page.locator("#f-cardNumber")).toBeFocused();
    await page.fill("#f-cardNumber", "5555 5555 5555 4444");
    await page.fill("#f-expiry", "12/30");
    await page.fill("#f-cvc", "123");
    await page.locator(".card-form button[type=submit]").click();
    await expect(page.locator("#f-cardNumber-error")).toContainText("туршилтын карт биш");

    await payByCard(page, "0002");
    await expect(page).toHaveURL(new RegExp(`/checkout/result/${number}$`));
    await expect(page.locator("h1")).toHaveText("Төлбөр амжилтгүй боллоо");
    await expect(page.locator(".timeline")).toContainText("Банк картыг татгалзлаа");
    await expectAccessible(page);

    await page.getByRole("link", { name: "Өөр аргаар төлөх" }).click();
    await expect(page.locator(".form-alert")).toContainText("банк картыг татгалзсан");
    await payByCard(page, "4242");
    await expect(page).toHaveURL(new RegExp(`/checkout/result/${number}$`));
    await expect(page.locator("h1")).toHaveText("Баярлалаа! Төлбөр төлөгдлөө");
    await expect(page.locator(".order-meta .status-badge")).toHaveText("Төлөгдсөн");
    await expect(page.locator(".order-view")).toContainText("•••• 4242");

    const context = await browser.newContext();
    const lab = await context.newPage();
    await labLogin(lab);
    await lab.goto("/lab/outbox");
    await expect(lab.locator(".outbox-item[data-kind=order_paid]", { hasText: number }).first()).toBeVisible();
    await context.close();
  });

  test("a logged-in customer's card asks for 3-D Secure: a wrong code is refused, 123456 pays", async ({ page }) => {
    await loginAs(page, "Батболд Ганбаатар");
    await addToBag(page, SCARF, null);
    const { number } = await memberOrder(page, "card");
    await payByCard(page, "3220");
    await expect(page).toHaveURL(new RegExp(`/checkout/pay/${number}$`));
    await expect(page.locator("h2#pay-panel-title")).toHaveText("3-D Secure баталгаажуулалт");
    await expect(page.locator(".pay-lead")).toContainText("•••• 3220");
    await expectAccessible(page);
    await page.fill("#f-otp", "111111");
    await page.locator(".otp-form button[type=submit]").click();
    await expect(page.locator("#f-otp-error")).toHaveText("Код буруу байна. Дахин оролдоно уу.");
    await page.fill("#f-otp", "123456");
    await page.locator(".otp-form button[type=submit]").click();
    await expect(page).toHaveURL(new RegExp(`/checkout/result/${number}$`));
    await expect(page.locator("h1")).toHaveText("Баярлалаа! Төлбөр төлөгдлөө");
    await page.goto("/account/orders");
    await expect(page.locator(".order-row", { hasText: number }).locator(".status-badge")).toHaveText("Төлөгдсөн");
  });

  test("three wrong 3-D Secure codes fail the attempt", async ({ page }) => {
    await addToBag(page, SCARF, null);
    const { number } = await guestOrder(page, "card");
    await payByCard(page, "3220");
    for (let i = 0; i < 3; i++) {
      await page.fill("#f-otp", "000000");
      await page.locator(".otp-form button[type=submit]").click();
      if (i < 2) await expect(page.locator("#f-otp-error")).toBeVisible();
    }
    await expect(page).toHaveURL(new RegExp(`/checkout/result/${number}$`));
    await expect(page.locator("h1")).toHaveText("Төлбөр амжилтгүй боллоо");
  });

  test("a card the bank holds stays pending; released in the lab, the result page updates itself", async ({
    page,
    browser,
  }) => {
    await addToBag(page, SCARF, null);
    const { number } = await guestOrder(page, "card");
    await payByCard(page, "9995");
    await expect(page).toHaveURL(new RegExp(`/checkout/result/${number}$`));
    await expect(page.locator("h1")).toHaveText("Банк төлбөрийг шалгаж байна");
    await expect(page.getByRole("link", { name: "Төлбөр төлөх" })).toHaveCount(0);
    // Switching away while the bank holds the card is refused (it could be charged twice).
    const switchTry = await page.request.post(`/api/pay/${number}/method`, {
      form: { method: "qpay" },
      headers: { accept: "application/json", origin: new URL(page.url()).origin },
    });
    expect(switchTry.status()).toBe(422);
    expect(await switchTry.json()).toEqual({ ok: false, errors: { form: "bank_pending" } });

    const { context } = await settleInLab(browser, number, "Төлсөн болгох");
    await expect(page.locator("h1")).toHaveText("Баярлалаа! Төлбөр төлөгдлөө", { timeout: 15_000 });
    await context.close();
  });

  test("QPay counts down; the tester box on the page marks it paid", async ({ page }) => {
    await labLogin(page);
    await loginAs(page, "Батболд Ганбаатар");
    await addToBag(page, SCARF, null);
    const { number } = await memberOrder(page, "qpay");
    const qr = page.getByRole("img", { name: new RegExp(`${number} захиалгын QPay QR код`) });
    await expect(qr).toBeVisible();
    await expect(qr.locator("svg")).toHaveCount(1);
    const first = await page.locator(".pay-clock").textContent();
    expect(first).toMatch(/^1[45]:\d\d$/);
    await expect(page.locator(".pay-clock")).not.toHaveText(first!, { timeout: 5_000 });
    await page.getByRole("link", { name: "Төлбөр шалгах" }).click();
    await expect(page.locator(".pay-watch-msg")).toContainText("хараахан орж ирээгүй");
    await expectAccessible(page);
    await page.locator(".pay-lab").getByRole("button", { name: "Төлсөн болгох" }).click();
    await expect(page).toHaveURL(new RegExp(`/checkout/result/${number}$`));
    await expect(page.locator("h1")).toHaveText("Баярлалаа! Төлбөр төлөгдлөө");
    await expect(page.locator(".order-view")).toContainText("QPay-ээр төлөгдлөө");
  });

  test("a guest's QPay paid from /lab/payments: the open page moves on by itself", async ({ page, browser }) => {
    await addToBag(page, SCARF, null);
    const { number } = await guestOrder(page, "qpay", "guest.qpay@example.mn");
    await expect(page.locator(".pay-lab")).toHaveCount(0); // only testers see the shop's side
    const { context, lab } = await settleInLab(browser, number, "Төлсөн болгох");
    await expect(page).toHaveURL(new RegExp(`/checkout/result/${number}$`), { timeout: 15_000 });
    await expect(page.locator("h1")).toHaveText("Баярлалаа! Төлбөр төлөгдлөө");
    await lab.goto("/lab/outbox");
    await expect(lab.locator(".outbox-item[data-kind=order_paid]", { hasText: number }).first()).toBeVisible();
    await expect(lab.locator(".outbox-item[data-kind=order_paid]", { hasText: number }).first()).toContainText(
      `Захиалга ${number}: төлбөр төлөгдлөө`,
    );
    await context.close();
  });

  test("a guest's bank transfer: details to copy, a checked receipt, confirmed in the lab", async ({
    page,
    browser,
  }) => {
    await addToBag(page, SCARF, null);
    const { number } = await guestOrder(page, "transfer");
    const details = page.locator(".transfer-details");
    await expect(details).toContainText("5000 123 456");
    await expect(details).toContainText(number);
    await expect(details).toContainText("ТАЛ ХХК");
    await expect(details).toContainText("24 цаг");
    await expectAccessible(page);
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await details
      .locator("div", { hasText: "Данс" })
      .getByRole("button", { name: /Хуулах/ })
      .click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("5000123456");

    await page.setInputFiles("#f-receipt", { name: "note.txt", mimeType: "text/plain", buffer: Buffer.from("hi") });
    await page.locator(".receipt-form button[type=submit]").click();
    await expect(page.locator("#f-receipt-error")).toContainText("JPG, PNG эсвэл PDF");
    await page.setInputFiles("#f-receipt", {
      name: "big.png",
      mimeType: "image/png",
      buffer: Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]),
    });
    await page.locator(".receipt-form button[type=submit]").click();
    await expect(page.locator("#f-receipt-error")).toContainText("5 MB");
    // Far over: refused before the body is read.
    await page.setInputFiles("#f-receipt", {
      name: "huge.png",
      mimeType: "image/png",
      buffer: Buffer.concat([PNG, Buffer.alloc(9 * 1024 * 1024)]),
    });
    await page.locator(".receipt-form button[type=submit]").click();
    await expect(page.locator("#f-receipt-error")).toContainText("5 MB");
    await expect(page).toHaveURL(new RegExp(`/checkout/pay/${number}$`));
    await page.setInputFiles("#f-receipt", { name: "Хаан банк баримт.png", mimeType: "image/png", buffer: PNG });
    await page.locator(".receipt-form button[type=submit]").click();
    await expect(page).toHaveURL(new RegExp(`/checkout/result/${number}$`));
    await expect(page.locator("h1")).toHaveText("Баримтыг хүлээн авлаа");
    await expect(page.locator(".timeline")).toContainText("Хаан банк баримт.png");

    const context = await browser.newContext();
    const lab = await context.newPage();
    await labLogin(lab);
    await lab.goto("/lab/payments");
    const row = lab.locator(`.lab-pay[data-number="${number}"]`);
    await expect(row).toHaveAttribute("data-stage", "receipt");
    const href = await row.getByRole("link", { name: "Баримт харах" }).getAttribute("href");
    const receipt = await lab.request.get(href!);
    expect(receipt.status()).toBe(200);
    expect(receipt.headers()["content-type"]).toBe("image/png");
    expect(Buffer.from(await receipt.body()).equals(PNG)).toBe(true);
    // The customer cannot open it.
    expect((await page.request.get(href!)).status()).toBe(401);
    await row.getByRole("button", { name: "Төлсөн болгох" }).click();
    await expect(page.locator("h1")).toHaveText("Баярлалаа! Төлбөр төлөгдлөө", { timeout: 15_000 });
    await context.close();
  });

  test("a logged-in transfer the lab rejects: the customer hears, then pays by QPay", async ({ page, browser }) => {
    await loginAs(page, "Батболд Ганбаатар");
    await addToBag(page, SCARF, null);
    const { number } = await memberOrder(page, "transfer");
    await page.setInputFiles("#f-receipt", { name: "receipt.png", mimeType: "image/png", buffer: PNG });
    await page.locator(".receipt-form button[type=submit]").click();
    await expect(page.locator("h1")).toHaveText("Баримтыг хүлээн авлаа");
    const { context, lab } = await settleInLab(browser, number, "Амжилтгүй болгох");
    await expect(page.locator("h1")).toHaveText("Төлбөр амжилтгүй боллоо", { timeout: 15_000 });
    await lab.goto("/lab/outbox");
    await expect(lab.locator(".outbox-item[data-kind=payment_failed]", { hasText: number }).first()).toBeVisible();
    await page.getByRole("link", { name: "Өөр аргаар төлөх" }).click();
    await page.locator(".pay-methods").getByRole("button", { name: "QPay" }).click();
    await expect(page.getByRole("img", { name: /QPay QR код/ })).toBeVisible();
    const second = await settleInLab(browser, number, "Төлсөн болгох");
    await expect(page).toHaveURL(new RegExp(`/checkout/result/${number}$`), { timeout: 15_000 });
    await expect(page.locator(".order-view")).toContainText("QPay-ээр төлөгдлөө");
    await second.context.close();
    await context.close();
  });

  test("a logged-in customer's cash-on-delivery order goes straight to the result", async ({ page }) => {
    await loginAs(page, "Батболд Ганбаатар");
    await addToBag(page, SCARF, null);
    const { number } = await memberOrder(page, "cod");
    await expect(page.locator("h1")).toHaveText("Захиалга баталгаажлаа");
    // Its pay page has nothing to pay.
    await page.goto(`/checkout/pay/${number}`);
    await expect(page).toHaveURL(new RegExp(`/checkout/result/${number}$`));
  });

  test("without JavaScript a card still pays: errors come back on the page", async ({ browser }) => {
    const withJs = await browser.newContext();
    const setup = await withJs.newPage();
    await addToBag(setup, SCARF, null);
    const { number } = await guestOrder(setup, "card");
    const state = await withJs.storageState();
    await withJs.close();
    const context = await browser.newContext({ javaScriptEnabled: false, storageState: state });
    const page = await context.newPage();
    await page.goto(`/checkout/pay/${number}`);
    await page.fill("#f-cardNumber", "4242 4242 4242 4241");
    await page.fill("#f-expiry", "12/30");
    await page.fill("#f-cvc", "123");
    await page.locator(".card-form button[type=submit]").click();
    await expect(page.locator("#f-cardNumber-error")).toContainText("Картын дугаар буруу");
    await page.fill("#f-cardNumber", "4242 4242 4242 4242");
    await page.fill("#f-expiry", "12/30");
    await page.fill("#f-cvc", "123");
    await page.locator(".card-form button[type=submit]").click();
    await expect(page).toHaveURL(new RegExp(`/checkout/result/${number}$`));
    await expect(page.locator("h1")).toHaveText("Баярлалаа! Төлбөр төлөгдлөө");
    await context.close();
  });

  test("another browser cannot see or pay someone else's order", async ({ page, browser }) => {
    await addToBag(page, SCARF, null);
    const { number } = await guestOrder(page, "qpay");
    const stranger = await browser.newContext();
    const other = await stranger.newPage();
    expect((await other.goto(`/checkout/pay/${number}`))?.status()).toBe(404);
    expect((await other.request.get(`/api/pay/${number}/status`)).status()).toBe(404);
    const post = await other.request.post(`/api/pay/${number}/card`, {
      form: { cardNumber: "4242424242424242", expiry: "12/30", cvc: "123" },
      headers: { origin: "http://localhost:3200" },
    });
    expect(post.status()).toBe(404);
    // Cross-site posts are refused before anything else.
    const forged = await page.request.post(`/api/pay/${number}/card`, {
      form: { cardNumber: "4242424242424242", expiry: "12/30", cvc: "123" },
      headers: { origin: "https://evil.example" },
    });
    expect(forged.status()).toBe(403);
    await stranger.close();
  });
});

test.describe("order tracking (M2.4)", () => {
  test("number and phone find an order on any device; a wrong phone finds nothing", async ({ page, browser }) => {
    await addToBag(page, SCARF, null);
    const { number, phone } = await guestOrder(page, "cod");

    const device = await browser.newContext();
    const other = await device.newPage();
    // The link in the e-mail: the number is filled in, the order stays hidden until the phone matches.
    await other.goto(`/order/track?number=${number}`);
    await expect(other.locator("h1")).toHaveText("Захиалгаа хянах");
    await expect(other.locator("#f-number")).toHaveValue(number);
    await expect(other.locator(".order-view")).toHaveCount(0);
    await expectAccessible(other);

    await other.fill("#f-phone", "9900 0098");
    await other.locator(".track-form button[type=submit]").click();
    await expect(other.locator(".form-alert")).toContainText("олдсонгүй");
    expect(other.url()).not.toContain("9900");

    await other.fill("#f-number", number.replace("TAL-", "tal "));
    await other.fill("#f-phone", `+976 ${phone.slice(0, 4)} ${phone.slice(4)}`);
    await other.locator(".track-form button[type=submit]").click();
    await expect(other.locator(".track-result h2")).toHaveText(`${number} захиалга`);
    await expect(other.locator(".order-meta .status-badge")).toHaveText("Бэлтгэж буй");
    await expect(other.getByRole("button", { name: "Захиалгын талаар асуух" })).toBeVisible();
    expect(other.url()).not.toContain(phone);
    await expectAccessible(other);
    await device.close();
  });

  test("the tracker refuses cross-site posts", async ({ request }) => {
    const response = await request.post("/api/order/track", {
      headers: { origin: "https://evil.example" },
      form: { number: "TAL-10001", phone: "99000012" },
    });
    expect(response.status()).toBe(403);
  });
});

test.describe("payment API contract (M2.4)", () => {
  test("status, card, OTP, method and receipt answer with the documented codes and shapes", async ({ page }) => {
    await addToBag(page, SCARF, null);
    const { number } = await guestOrder(page, "card");
    const origin = new URL(page.url()).origin;
    const json = { accept: "application/json", origin };
    const api = `/api/pay/${number}`;

    const status = await page.request.get(`${api}/status`);
    expect(status.status()).toBe(200);
    expect(status.headers()["cache-control"]).toBe("no-store");
    expect(await status.json()).toEqual({ state: "pending" });

    // Script clients get field errors as JSON (422) …
    const bad = await page.request.post(`${api}/card`, { form: { cardNumber: "4242" }, headers: json });
    expect(bad.status()).toBe(422);
    expect(await bad.json()).toEqual({
      ok: false,
      errors: { cardNumber: "invalid", expiry: "required", cvc: "required" },
    });
    // … plain forms a 303 back to the page with error codes only, never the values typed.
    const plain = await page.request.post(`${api}/card`, {
      form: { cardNumber: "4242", expiry: "12/30", cvc: "123" },
      headers: { origin },
      maxRedirects: 0,
    });
    expect(plain.status()).toBe(303);
    expect(plain.headers()["location"]).toBe(`/checkout/pay/${number}?e_cardNumber=invalid`);

    const method = await page.request.post(`${api}/method`, { form: { method: "cod" }, headers: json });
    expect(method.status()).toBe(422);
    expect(await method.json()).toEqual({ ok: false, errors: { form: "invalid" } });
    // No 3-D Secure step is waiting: the OTP endpoint sends the visitor back to the pay page.
    const otp = await page.request.post(`${api}/otp`, { form: { otp: "123456" }, headers: json });
    expect(await otp.json()).toEqual({ ok: true, next: `/checkout/pay/${number}` });
    const receipt = await page.request.post(`${api}/receipt`, {
      multipart: { receipt: { name: "r.png", mimeType: "image/png", buffer: PNG } },
      headers: json,
    });
    expect(await receipt.json()).toEqual({ ok: true, next: `/checkout/result/${number}` });
    expect(await (await page.request.get(`${api}/status`)).json()).toEqual({ state: "receipt" });

    const paid = await page.request.post(`${api}/card`, {
      form: { cardNumber: "4242 4242 4242 4242", expiry: "12/30", cvc: "123" },
      headers: json,
    });
    expect(await paid.json()).toEqual({ ok: true, next: `/checkout/result/${number}` });
    expect(await (await page.request.get(`${api}/status`)).json()).toEqual({ state: "paid" });
    // A paid order takes no second payment: every action points at the result.
    const again = await page.request.post(`${api}/method`, { form: { method: "qpay" }, headers: json });
    expect(await again.json()).toEqual({ ok: true, next: `/checkout/result/${number}` });
  });

  test("lab endpoints need the lab passcode; cross-site posts are refused", async ({ request }) => {
    const origin = "http://localhost:3200";
    expect(
      (await request.post("/api/lab/payments/1", { form: { action: "paid" }, headers: { origin } })).status(),
    ).toBe(401);
    expect(
      (
        await request.post("/api/lab/payments/1", {
          form: { action: "paid" },
          headers: { origin: "https://evil.example" },
        })
      ).status(),
    ).toBe(403);
    expect((await request.get("/api/lab/receipts/1")).status()).toBe(401);
  });
});

test("paying by card works from the keyboard alone", async ({ page }) => {
  await addToBag(page, SCARF, null);
  const { number } = await guestOrder(page, "card");
  await page.locator("body").focus();
  // Tab to the 4242 card's «Бөглөх», press Enter (it fills the form and moves to «Төлөх»), Enter again.
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    const on = await page.evaluate(() => document.activeElement?.textContent ?? "");
    if (on.includes("4242") && on.includes("Бөглөх")) break;
  }
  await page.keyboard.press("Enter");
  await expect(page.locator(".card-form button[type=submit]")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/checkout/result/${number}$`));
  await expect(page.locator("h1")).toHaveText("Баярлалаа! Төлбөр төлөгдлөө");
});
