import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { LAB_PASSCODE } from "../playwright.config";

export async function labLogin(page: Page) {
  await page.goto("/lab/login?next=/lab");
  await page.fill("#passcode", LAB_PASSCODE);
  await Promise.all([page.waitForURL(/\/lab(\?|$)/), page.click("button[type=submit]")]);
}

/** Page-structure rules that fail at any impact: screen-reader users navigate by them. */
const STRUCTURE_RULES = new Set(["heading-order", "landmark-one-main", "page-has-heading-one", "landmark-unique"]);

/** WCAG 2.2 AA via axe: no serious or critical violations, and no page-structure problems. */
export async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  const blocking = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical" || STRUCTURE_RULES.has(v.id),
  );
  expect(blocking.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

/** Wait until the widget (the stub in tests) has announced itself and received context. */
export async function voicolloState(page: Page) {
  await page.waitForFunction(() => {
    const w = window as unknown as { Voicollo?: { getState?: () => { context: unknown } } };
    return Boolean(w.Voicollo?.getState?.().context);
  });
  return page.evaluate(() =>
    (window as unknown as { Voicollo: { getState: () => { context: { cart_value: number } } } }).Voicollo.getState(),
  );
}

export const GOBI = "/product/goviin-noolooran-tsamts";
/** A 129,000₮ scarf with untracked stock: payment tests can buy it as often as they like. */
export const SCARF = "/product/noolooran-oroolt-classic";
/** A fictional number outside the fixtures' 9900 0001–0099, unique per call. */
let phoneSeq = 0;
export const freshPhone = () => `9900${String(2000 + ((Date.now() + phoneSeq++) % 8000)).padStart(4, "0")}`;

export async function addToBag(page: Page, path = GOBI, size: string | null = "S") {
  await page.goto(path);
  if (size) await page.locator(".size-chip", { hasText: new RegExp(`^${size}$`) }).click();
  await page.locator(".buy-add").click();
  await expect(page.locator(".cart-drawer")).toBeVisible();
  await page.keyboard.press("Escape");
}

export async function loginAs(page: Page, persona: string) {
  await page.goto("/login");
  await page.locator(".persona", { hasText: persona }).click();
  await expect(page).toHaveURL(/\/account$/);
}

/** «Үргэлжлүүлэх» on the checkout step that is showing. */
export const cont = (page: Page) =>
  page.locator(".checkout-step[data-active] .step-nav").getByRole("button", { name: "Үргэлжлүүлэх" });
export const place = (page: Page) => page.getByRole("button", { name: /Захиалга баталгаажуулах/ });

export type Method = "qpay" | "card" | "transfer" | "cod";

/** A guest's order from a filled bag, delivered in Sükhbaatar; returns its number and phone. */
export async function guestOrder(page: Page, payment: Method, email?: string) {
  await page.goto("/checkout");
  const phone = freshPhone();
  await page.fill("#co-phone", phone);
  await page.fill("#co-name", "Төлбөр Туршилт");
  if (email) await page.fill("#co-email", email);
  await cont(page).click();
  await page.selectOption("#co-areaId", "sukhbaatar");
  await page.fill("#co-building", "Энхтайваны өргөн чөлөө 1");
  await cont(page).click();
  await page.locator(`input[name=payment][value=${payment}]`).check();
  await cont(page).click();
  await place(page).click();
  await expect(page).toHaveURL(payment === "cod" ? /\/checkout\/result\/TAL-\d+/ : /\/checkout\/pay\/TAL-\d+/);
  return { number: new URL(page.url()).pathname.split("/").pop()!, phone };
}

/** A logged-in order by Батболд (saved contact and home address). */
export async function memberOrder(page: Page, payment: Method) {
  await page.goto("/checkout");
  await cont(page).click();
  await expect(page.locator(".option-card[data-checked]", { hasText: "Гэр" })).toBeVisible();
  await cont(page).click();
  await page.locator(`input[name=payment][value=${payment}]`).check();
  await cont(page).click();
  await place(page).click();
  await expect(page).toHaveURL(payment === "cod" ? /\/checkout\/result\/TAL-\d+/ : /\/checkout\/pay\/TAL-\d+/);
  return { number: new URL(page.url()).pathname.split("/").pop()! };
}
