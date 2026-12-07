import { expect, test } from "@playwright/test";
import { voicolloState } from "./helpers";

/*
 * docs/03 §1.3 and playbook W-05: the site's own buttons — «Стилисттэй зөвлөх» on a
 * product, «Цаг захиалах» on the services, «Чатаар асуух» in the help centre — open the
 * widget through `Voicollo.open()`. The local stub records whether it is open.
 */
const BUTTONS: [string, string][] = [
  ["/product/goviin-noolooran-tsamts", "Стилисттэй зөвлөх"],
  ["/services", "Цаг захиалах"],
  ["/help/khurgelt", "Чатаар асуух"],
];

test.describe("site buttons open the chat (W-05)", () => {
  for (const [path, label] of BUTTONS) {
    test(`${path}: «${label}» calls Voicollo.open()`, async ({ page }) => {
      await page.goto(path);
      expect((await voicolloState(page)) as unknown as { open: boolean }).toMatchObject({ open: false });
      await page.getByRole("button", { name: label }).first().click();
      await expect
        .poll(() =>
          page.evaluate(
            () => (window as unknown as { Voicollo: { getState: () => { open: boolean } } }).Voicollo.getState().open,
          ),
        )
        .toBe(true);
    });
  }
});
