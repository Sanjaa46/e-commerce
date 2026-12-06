import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, labLogin } from "./helpers";

const GOBI = "/product/goviin-noolooran-tsamts";
/** A fictional number outside the fixtures' 9900 0001–0099, unique per run. */
const freshPhone = () => `99002${String(Date.now()).slice(-3)}`;

async function addToBag(page: Page, path = GOBI, size: string | null = "S") {
  await page.goto(path);
  if (size) await page.locator(".size-chip", { hasText: new RegExp(`^${size}$`) }).click();
  await page.locator(".buy-add").click();
  await expect(page.locator(".cart-drawer")).toBeVisible();
  await page.keyboard.press("Escape");
}

async function loginAs(page: Page, persona: string) {
  await page.goto("/login");
  await page.locator(".persona", { hasText: persona }).click();
  await expect(page).toHaveURL(/\/account$/);
}

const cont = (page: Page) =>
  page.locator(".checkout-step[data-active] .step-nav").getByRole("button", { name: "Үргэлжлүүлэх" });
const place = (page: Page) => page.getByRole("button", { name: /Захиалга баталгаажуулах/ });

test.describe("checkout (M2.3)", () => {
  test("a guest's cash-on-delivery order: each step checks itself, the order is confirmed", async ({ page }) => {
    await addToBag(page);
    await page.goto("/checkout");
    await expect(page.locator(".progress-step[aria-current=step]")).toContainText("Мэдээлэл");
    await expectAccessible(page);
    await cont(page).click();
    await expect(page.locator("#co-phone-error")).toBeVisible();
    await expect(page.locator("#co-name-error")).toBeVisible();
    await expect(page.locator("#co-phone")).toBeFocused();
    const phone = freshPhone();
    await page.fill("#co-phone", phone);
    await page.fill("#co-name", "Зочин Туршилт");
    await cont(page).click();
    await expect(page.locator(".progress-step[aria-current=step]")).toContainText("Хүргэлт");
    await page.selectOption("#co-areaId", "sukhbaatar");
    await cont(page).click();
    await expect(page.locator("#co-building-error")).toBeVisible();
    await page.fill("#co-building", "Энхтайваны өргөн чөлөө 1");
    await page.fill("#co-door", "3 тоот");
    await expect(page.locator(".delivery-quote")).toContainText("Үнэгүй");
    await cont(page).click();
    await page.locator(".option-card", { hasText: "Хүлээн авахдаа бэлнээр" }).click();
    await cont(page).click();
    await expect(page.locator(".review-list")).toContainText("Энхтайваны өргөн чөлөө 1");
    await expect(page.locator(".review-list")).toContainText("Хүлээн авахдаа бэлнээр");
    await expectAccessible(page);
    await place(page).click();
    await expect(page).toHaveURL(/\/checkout\/result\/TAL-\d+$/);
    await expect(page.locator("h1")).toHaveText("Захиалга баталгаажлаа");
    await expect(page.locator(".order-meta .status-badge")).toHaveText("Бэлтгэж буй");
    await expect(page.locator(".bag-count")).toHaveCount(0);
    await expectAccessible(page);
    const number = page.url().split("/").pop()!;
    // The confirmation text is in the outbox.
    await labLogin(page);
    await page.goto("/lab/outbox");
    await expect(page.locator(".outbox-item[data-kind=order_placed]", { hasText: number }).first()).toBeVisible();
  });

  test("a logged-in customer uses a saved address and QPay; the order is in the account", async ({ page }) => {
    await loginAs(page, "Батболд Ганбаатар");
    await addToBag(page);
    await page.goto("/checkout");
    await expect(page.locator("#co-name")).toHaveValue("Батболд Ганбаатар");
    await expect(page.locator("#co-phone")).toHaveValue("9900 0012");
    await cont(page).click();
    await expect(page.locator(".option-card[data-checked]", { hasText: "Гэр" })).toBeVisible();
    await cont(page).click();
    await expect(page.locator(".option-card[data-checked]", { hasText: "QPay" })).toBeVisible();
    await cont(page).click();
    await place(page).click();
    await expect(page).toHaveURL(/\/checkout\/pay\/TAL-\d+$/);
    const number = page.url().split("/").pop()!;
    await page.goto("/account/orders");
    const row = page.locator(".order-row", { hasText: number });
    await expect(row.locator(".status-badge")).toHaveText("Төлбөр хүлээж буй");
    await row.click();
    await expect(page.locator(".order-view")).toContainText("13-р хороолол");
  });

  test("cash on delivery is offered only for Ulaanbaatar's districts", async ({ page }) => {
    // A 129,000₮ scarf: under the aimags' 300,000₮ free-delivery line.
    await addToBag(page, "/product/noolooran-oroolt-classic", null);
    await page.goto("/checkout");
    await page.fill("#co-phone", freshPhone());
    await page.fill("#co-name", "Аймгийн Туршилт");
    await cont(page).click();
    await page.selectOption("#co-areaId", "darkhan-uul");
    await page.fill("#co-building", "Дархан, 3-р хороолол");
    await expect(page.locator(".delivery-quote")).toContainText("15,000₮");
    await cont(page).click();
    await expect(page.locator("input[name=payment][value=cod]")).toBeDisabled();
    // Pickup: free, and no cash on delivery either.
    await page.locator(".progress-node", { hasText: "Хүргэлт" }).click();
    await page.locator(".choice", { hasText: "Очиж авах" }).click();
    await expect(page.locator(".option-card", { hasText: "ТАЛ Зайсан" })).toBeVisible();
    await expect(page.locator(".delivery-quote")).toBeVisible();
    await cont(page).click();
    await expect(page.locator("input[name=payment][value=cod]")).toBeDisabled();
    await expect(page.getByTestId("checkout-total")).toHaveText("129,000₮");
  });

  test("WELCOME10 is refused for a returning customer and taken off a first order", async ({ browser }) => {
    const a = await browser.newContext();
    const page = await a.newPage();
    await loginAs(page, "Батболд Ганбаатар");
    await addToBag(page);
    await page.goto("/checkout");
    await page.locator("#promo-checkout").fill("WELCOME10");
    await page.locator(".checkout-summary .promo-form button[type=submit]").click();
    await expect(page.locator(".checkout-summary .promo-applied")).toContainText("WELCOME10");
    for (let i = 0; i < 3; i++) await cont(page).click();
    await place(page).click();
    await expect(page.locator(".form-alert")).toContainText("анхны захиалгад");
    await expect(page).toHaveURL(/\/checkout$/);
    await page.locator(".checkout-summary .promo-applied button").click();
    await place(page).click();
    await expect(page).toHaveURL(/\/checkout\/pay\/TAL-\d+$/);
    await a.close();

    const b = await browser.newContext();
    const saraa = await b.newPage();
    await loginAs(saraa, "Сараа Дорж");
    await addToBag(saraa);
    await saraa.goto("/checkout");
    await saraa.locator("#promo-checkout").fill("WELCOME10");
    await saraa.locator(".checkout-summary .promo-form button[type=submit]").click();
    await expect(saraa.getByTestId("checkout-total")).toHaveText("350,100₮");
    await cont(saraa).click();
    await saraa.fill("#co-building", "Энхтайваны өргөн чөлөө 5");
    await cont(saraa).click();
    await cont(saraa).click();
    await place(saraa).click();
    await expect(saraa).toHaveURL(/\/checkout\/pay\/TAL-\d+$/);
    await b.close();
  });

  test("a gift card alone needs an e-mail and no address", async ({ page }) => {
    await page.goto("/product/belgiin-kart");
    await page.locator(".chip-check", { hasText: "100,000₮" }).click();
    await page.locator(".buy-add").click();
    await expect(page.locator(".cart-drawer")).toBeVisible();
    await page.goto("/checkout");
    await page.fill("#co-phone", freshPhone());
    await page.fill("#co-name", "Бэлэг Туршилт");
    await cont(page).click();
    await expect(page.locator("#co-email-error")).toContainText("и-мэйлээр");
    await page.fill("#co-email", "gift.buyer@example.mn");
    await cont(page).click();
    await expect(page.locator(".checkout-step[data-active] .notice")).toContainText("и-мэйлд очно");
    await expect(page.locator("#co-building")).toBeHidden();
    await cont(page).click();
    await expect(page.locator("input[name=payment][value=cod]")).toBeDisabled();
    await cont(page).click();
    await place(page).click();
    await expect(page).toHaveURL(/\/checkout\/pay\/TAL-\d+$/);
  });

  test("without JavaScript the checkout is one form that still places the order", async ({ browser }) => {
    const withJs = await browser.newContext();
    const setup = await withJs.newPage();
    await addToBag(setup);
    const state = await withJs.storageState();
    await withJs.close();
    const context = await browser.newContext({ javaScriptEnabled: false, storageState: state });
    const page = await context.newPage();
    await page.goto("/checkout");
    // Every step shows at once.
    await expect(page.locator(".checkout-step")).toHaveCount(4);
    for (const step of await page.locator(".checkout-step").all()) await expect(step).toBeVisible();
    await page.fill("#co-phone", freshPhone());
    await page.fill("#co-name", "Скриптгүй Туршилт");
    await page.selectOption("#co-areaId", "bayanzurkh");
    await page.fill("#co-building", "13-р хороолол, 1-р байр");
    await page.locator("input[name=payment][value=cod]").check();
    await place(page).click();
    await expect(page).toHaveURL(/\/checkout\/result\/TAL-\d+$/);
    await expect(page.locator("h1")).toHaveText("Захиалга баталгаажлаа");
    await context.close();
  });

  test("checkout refuses cross-site posts", async ({ request }) => {
    const response = await request.post("/api/checkout", {
      headers: { origin: "https://evil.example" },
      form: { name: "x" },
    });
    expect(response.status()).toBe(403);
  });
});
