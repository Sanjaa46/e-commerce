import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, labLogin } from "./helpers";

/** A fictional number outside the fixtures' 9900 0001–0099, unique per run. */
const freshPhone = () => `99001${String(Date.now()).slice(-3)}`;

async function loginAs(page: Page, persona: string) {
  await page.goto("/login");
  await page.locator(".persona", { hasText: persona }).click();
  await expect(page).toHaveURL(/\/account$/);
}

/** Signs up a new account in this page's context and returns its login details. */
async function signUp(page: Page, name: string) {
  const phone = freshPhone();
  const password = "Tal-account-2026";
  await page.goto("/signup");
  await page.fill("#f-name", name);
  await page.fill("#f-phone", phone);
  await page.fill("#f-password", password);
  await page.getByRole("button", { name: "Бүртгүүлэх" }).click();
  await expect(page).toHaveURL(/\/account\?welcome=1$/);
  return { phone, password };
}

async function latestOutboxLink(page: Page, to: string): Promise<string> {
  await labLogin(page);
  await page.goto("/lab/outbox");
  const item = page.locator(".outbox-item", { hasText: to }).first();
  await expect(item).toBeVisible();
  return (await item.locator(".outbox-link").getAttribute("href"))!;
}

test.describe("accounts (M2)", () => {
  test("a test persona logs in with one click, and out again", async ({ page }) => {
    await page.goto("/login");
    await expectAccessible(page);
    await expect(page.locator(".persona")).toHaveCount(6);
    await page.locator(".persona", { hasText: "Батболд Ганбаатар" }).click();
    await expect(page).toHaveURL(/\/account$/);
    await expect(page.locator(".account-hello")).toContainText("Батболд Ганбаатар");
    await expect(page.locator(".shell-icon-account[data-signed-in]")).toHaveCount(1);
    await expect(page.locator('meta[name="googlebot"]')).toHaveAttribute("content", "noindex");
    // Logged in, /login sends the visitor on.
    await page.goto("/login");
    await expect(page).toHaveURL(/\/account$/);
    await page.getByRole("button", { name: "Гарах" }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator(".shell-icon-account[data-signed-in]")).toHaveCount(0);
    await page.goto("/account");
    await expect(page).toHaveURL(/\/login$/);
  });

  test("a wrong password is refused without saying which part was wrong", async ({ page }) => {
    await page.goto("/login");
    await page.fill("#f-identifier", "batbold@example.mn");
    await page.fill("#f-password", "not-the-password-1");
    await page.getByRole("button", { name: "Нэвтрэх", exact: true }).click();
    await expect(page.locator(".form-alert")).toContainText("таарахгүй");
    await expect(page).toHaveURL(/\/login$/);
    // A phone number works as the login name too.
    await page.fill("#f-identifier", "9900 0012");
    await page.fill("#f-password", "Tal-test-2026");
    await page.getByRole("button", { name: "Нэвтрэх", exact: true }).click();
    await expect(page).toHaveURL(/\/account$/);
  });

  test("the forms work without JavaScript", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/login");
    await page.fill("#f-identifier", "anna@example.mn");
    await page.fill("#f-password", "wrong-password-2");
    await page.getByRole("button", { name: "Нэвтрэх", exact: true }).click();
    await expect(page).toHaveURL(/\/login\?e_form=invalid$/);
    await expect(page.locator(".form-alert")).toBeVisible();
    await page.locator(".persona", { hasText: "Anna Petersen" }).click();
    await expect(page).toHaveURL(/\/account$/);
    await context.close();
  });

  test("signup checks each field, creates the account and sends a welcome e-mail", async ({ page }) => {
    await page.goto("/signup");
    await expectAccessible(page);
    await page.getByRole("button", { name: "Бүртгүүлэх" }).click();
    await expect(page.locator("#f-name-error")).toBeVisible();
    await expect(page.locator("#f-phone-error")).toBeVisible();
    await expect(page.locator("#f-password-error")).toBeVisible();
    await expect(page.locator("#f-name")).toBeFocused();
    // A number that already has an account is refused.
    await page.fill("#f-name", "Туршилт Хэрэглэгч");
    await page.fill("#f-phone", "9900 0012");
    await page.fill("#f-password", "short1");
    await page.getByRole("button", { name: "Бүртгүүлэх" }).click();
    await expect(page.locator("#f-phone-error")).toContainText("бүртгэл үүссэн");
    await expect(page.locator("#f-password-error")).toContainText("8 тэмдэгт");
    const phone = freshPhone();
    const email = `new.${phone}@example.mn`;
    await page.fill("#f-phone", phone);
    await page.fill("#f-email", email);
    await page.fill("#f-password", "Tal-signup-2026");
    await page.getByRole("button", { name: "Бүртгүүлэх" }).click();
    await expect(page).toHaveURL(/\/account\?welcome=1$/);
    await expect(page.locator(".notice")).toBeVisible();
    await expect(page.locator(".account-hello")).toContainText("Туршилт Хэрэглэгч");
    await labLogin(page);
    await page.goto("/lab/outbox");
    await expect(page.locator(".outbox-item[data-kind=welcome]", { hasText: email })).toBeVisible();
  });

  test("a password reset goes through the outbox, works once, and ends older sessions", async ({ browser }) => {
    // A new account, so the personas keep their documented password.
    const setup = await browser.newContext();
    const page = await setup.newPage();
    const phone = freshPhone();
    const email = `reset.${phone}@example.mn`;
    await page.goto("/signup");
    await page.fill("#f-name", "Сэргээх Туршилт");
    await page.fill("#f-phone", phone);
    await page.fill("#f-email", email);
    await page.fill("#f-password", "Tal-before-2026");
    await page.getByRole("button", { name: "Бүртгүүлэх" }).click();
    await expect(page).toHaveURL(/\/account\?welcome=1$/);

    const other = await browser.newContext();
    const visitor = await other.newPage();
    await visitor.goto("/forgot-password");
    await visitor.fill("#f-identifier", email);
    await visitor.getByRole("button", { name: "Холбоос илгээх" }).click();
    await expect(visitor).toHaveURL(/\/forgot-password\?sent=1$/);
    // The same answer for an address with no account.
    await visitor.goto("/forgot-password");
    await visitor.fill("#f-identifier", "nobody.here@example.mn");
    await visitor.getByRole("button", { name: "Холбоос илгээх" }).click();
    await expect(visitor).toHaveURL(/\/forgot-password\?sent=1$/);

    const link = await latestOutboxLink(visitor, email);
    expect(link).toMatch(/\/reset-password\/[A-Za-z0-9_-]{40,}$/);
    await visitor.goto(link);
    await expect(visitor.locator("h1")).toHaveText("Шинэ нууц үг");
    await visitor.fill("#f-password", "Tal-after-2026");
    await visitor.getByRole("button", { name: "Нууц үг солих" }).click();
    await expect(visitor).toHaveURL(/\/account\?reset=1$/);
    // Spent: the link no longer works.
    await visitor.goto(link);
    await expect(visitor.locator("h1")).toHaveText("Холбоос хүчингүй байна");
    // The session started before the reset has ended.
    await page.goto("/account");
    await expect(page).toHaveURL(/\/login$/);
    await setup.close();
    await other.close();
  });

  test("a phone-only customer's reset link goes to the SMS outbox", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.fill("#f-identifier", "99000034");
    await page.getByRole("button", { name: "Холбоос илгээх" }).click();
    await expect(page).toHaveURL(/\/forgot-password\?sent=1$/);
    await labLogin(page);
    await page.goto("/lab/outbox");
    await expect(page.locator(".outbox-item[data-kind=password_reset]", { hasText: "9900 0034" })).toContainText(
      "/reset-password/",
    );
  });

  test("the account area shows the customer's own orders, in full", async ({ page }) => {
    await loginAs(page, "Батболд Ганбаатар");
    await expect(page.locator(".account-points")).toContainText("2,450");
    await expect(page.locator(".order-list li")).toHaveCount(3);
    await expectAccessible(page);
    await page.goto("/account/orders");
    await expect(page.locator(".order-list li")).toHaveCount(6);
    await expect(page.locator(".account-nav-link[aria-current=page]")).toHaveText("Захиалгууд");
    await page.locator(".order-row", { hasText: "TAL-10023" }).click();
    await expect(page.locator("h1")).toHaveText("Захиалга TAL-10023");
    await expect(page.locator(".order-meta .status-badge")).toHaveText("Илгээсэн");
    await expect(page.locator(".timeline li").first()).toBeVisible();
    await expect(page.locator(".order-view")).toContainText("Бэлгийн боодолтой");
    await expect(page.locator(".order-view")).toContainText("9900 0090");
    await expect(page.getByRole("button", { name: "Захиалгын талаар асуух" })).toBeVisible();
    await expectAccessible(page);
    // Someone else's order, and a guest order, do not exist for Батболд.
    for (const number of ["TAL-10004", "TAL-10002"]) {
      const response = await page.goto(`/account/orders/${number}`);
      expect(response?.status()).toBe(404);
    }
  });

  test("account pages send a logged-out visitor to /login and back", async ({ page }) => {
    await page.goto("/account/orders/TAL-10023");
    await expect(page).toHaveURL(/\/login\?next=%2Faccount%2Forders%2FTAL-10023$/);
    await page.locator(".persona", { hasText: "Батболд Ганбаатар" }).click();
    await expect(page).toHaveURL(/\/account\/orders\/TAL-10023$/);
  });

  test("the address book adds, edits, changes the default and deletes", async ({ page }) => {
    await signUp(page, "Хаяг Туршилт");
    await page.goto("/account/addresses");
    await expect(page.locator(".address-card")).toHaveCount(0);
    await page.fill("#f-label", "Гэр");
    await page.selectOption("#f-areaId", { label: "Баянзүрх" });
    await page.getByRole("button", { name: "Хадгалах" }).click();
    await expect(page.locator("#f-building-error")).toBeVisible();
    await page.fill("#f-building", "13-р хороолол, 42-р байр");
    await page.fill("#f-door", "2-р орц, 58 тоот");
    await page.getByRole("button", { name: "Хадгалах" }).click();
    await expect(page).toHaveURL(/\/account\/addresses\?saved=1$/);
    await expect(page.locator(".address-card")).toHaveCount(1);
    await expect(page.locator(".address-card[data-default]")).toContainText("Гэр");
    // A second address; the first stays the default until asked.
    await page.fill("#f-label", "Ажил");
    await page.selectOption("#f-areaId", { label: "Сүхбаатар" });
    await page.fill("#f-building", "Энхтайваны өргөн чөлөө 17/2");
    await page.getByRole("button", { name: "Хадгалах" }).click();
    await expect(page.locator(".address-card")).toHaveCount(2);
    await expect(page.locator(".address-card[data-default]")).toContainText("Гэр");
    await page.locator(".address-card", { hasText: "Ажил" }).getByRole("button", { name: "Үндсэн болгох" }).click();
    await expect(page.locator(".address-card[data-default]")).toContainText("Ажил");
    // Edit, then delete the default: the other address takes over.
    await page.locator(".address-card", { hasText: "Гэр" }).getByRole("link", { name: "Засах" }).click();
    await expect(page.locator("#f-building")).toHaveValue("13-р хороолол, 42-р байр");
    await page.fill("#f-label", "Гэр 2");
    await page.getByRole("button", { name: "Хадгалах" }).click();
    await expect(page.locator(".address-card", { hasText: "Гэр 2" })).toHaveCount(1);
    await page
      .locator(".address-card", { hasText: "Ажил" })
      .getByRole("button", { name: /Устгах/ })
      .click();
    await expect(page.locator(".address-card")).toHaveCount(1);
    await expect(page.locator(".address-card[data-default]")).toContainText("Гэр 2");
    await expectAccessible(page);
  });

  test("profile changes are saved; a new password ends the other sessions", async ({ browser }) => {
    const a = await browser.newContext();
    const page = await a.newPage();
    const { phone, password } = await signUp(page, "Профайл Туршилт");
    const b = await browser.newContext();
    const other = await b.newPage();
    await other.goto("/login");
    await other.fill("#f-identifier", phone);
    await other.fill("#f-password", password);
    await other.getByRole("button", { name: "Нэвтрэх", exact: true }).click();
    await expect(other).toHaveURL(/\/account$/);

    await page.goto("/account/profile");
    await expectAccessible(page);
    await page.fill("#f-phone", "9900 0012");
    await page
      .locator("form", { has: page.locator("#f-name") })
      .getByRole("button", { name: "Хадгалах" })
      .click();
    await expect(page.locator("#f-phone-error")).toContainText("бүртгэл үүссэн");
    await page.fill("#f-phone", phone);
    await page.fill("#f-name", "Профайл Шинэ");
    await page.selectOption("#f-locale", "en");
    await page
      .locator("form", { has: page.locator("#f-name") })
      .getByRole("button", { name: "Хадгалах" })
      .click();
    await expect(page).toHaveURL(/\/account\/profile\?saved=profile$/);
    await expect(page.locator("#f-name")).toHaveValue("Профайл Шинэ");
    await expect(page.locator("#f-locale")).toHaveValue("en");
    await expect(page.locator(".shell-icon-account")).toHaveAttribute("aria-label", /Профайл/);

    await page.fill("#f-current", "not-my-password-1");
    await page.fill("#f-password", "Tal-changed-2026");
    await page.getByRole("button", { name: "Нууц үг солих" }).click();
    await expect(page.locator("#f-current-error")).toBeVisible();
    await page.fill("#f-current", password);
    await page.fill("#f-password", "Tal-changed-2026");
    await page.getByRole("button", { name: "Нууц үг солих" }).click();
    await expect(page).toHaveURL(/\/account\/profile\?saved=password$/);
    await page.goto("/account");
    await expect(page).toHaveURL(/\/account$/);
    await other.goto("/account");
    await expect(other).toHaveURL(/\/login$/);
    await a.close();
    await b.close();
  });

  test("♡ on a product saves it; the wishlist lists and removes it", async ({ page }) => {
    await loginAs(page, "Батболд Ганбаатар");
    await page.goto("/account/wishlist");
    await expect(page.locator(".wishlist-grid > li")).toHaveCount(3);
    await page.goto("/product/goviin-noolooran-tsamts");
    const heart = page.locator(".wishlist-btn");
    await expect(heart).toHaveAttribute("aria-pressed", "false");
    await heart.click();
    await expect(heart).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(page.locator(".wishlist-btn")).toHaveAttribute("aria-pressed", "true");
    await page.goto("/account/wishlist");
    await expect(page.locator(".wishlist-grid > li")).toHaveCount(4);
    await expectAccessible(page);
    await page
      .locator(".wishlist-grid > li", { hasText: "Говийн ноолууран цамц" })
      .getByRole("button", { name: /Хасах/ })
      .click();
    await expect(page.locator(".wishlist-grid > li")).toHaveCount(3);
  });

  test("logged out, ♡ leads to the login and back to the product", async ({ page }) => {
    await page.goto("/product/goviin-noolooran-tsamts");
    await page.locator(".wishlist-btn").click();
    await expect(page).toHaveURL(/\/login\?next=%2Fproduct%2Fgoviin-noolooran-tsamts$/);
    await page.locator(".persona", { hasText: "Сараа Дорж" }).click();
    await expect(page).toHaveURL(/\/product\/goviin-noolooran-tsamts$/);
    await expect(page.locator(".wishlist-btn")).toHaveAttribute("aria-pressed", "false");
  });

  test("auth writes refuse cross-site requests", async ({ request }) => {
    const response = await request.post("/api/auth/login", {
      headers: { origin: "https://evil.example" },
      form: { identifier: "batbold@example.mn", password: "Tal-test-2026" },
    });
    expect(response.status()).toBe(403);
  });
});
