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
