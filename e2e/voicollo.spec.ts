import { createHmac } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, labLogin, loginAs, voicolloState } from "./helpers";

/*
 * Contract: docs/03 §1.2 — the widget identity token of a logged-in customer, signed
 * on the server (HS256, one hour) and read by the widget at boot. The signature is
 * checked here independently, with node:crypto, against the secret set in /lab.
 */

const SECRET = "e2e-identity-secret-0123456789abcdef";

function decode(token: string) {
  const [h, p, signature] = token.split(".") as [string, string, string];
  return {
    header: JSON.parse(Buffer.from(h, "base64url").toString()) as Record<string, unknown>,
    payload: JSON.parse(Buffer.from(p, "base64url").toString()) as Record<string, unknown> & {
      iat: number;
      exp: number;
    },
    signedBy: (secret: string) => createHmac("sha256", secret).update(`${h}.${p}`).digest("base64url") === signature,
  };
}

async function tokenOn(page: Page, path = "/") {
  await page.goto(path);
  await expect(page.locator("script[data-key]")).toHaveCount(1);
  return page.locator("script[data-key]").getAttribute("data-identity-token");
}

/** /lab/voicollo: the identity secret (null clears the lab's) and the test switches. */
async function labIdentity(page: Page, { secret, switches = [] }: { secret?: string | null; switches?: string[] }) {
  await page.goto("/lab/voicollo");
  if (secret !== undefined) {
    if (secret === null) {
      const clear = page.locator("input[name=clear_identity_secret]");
      if (await clear.count()) await clear.check();
    } else {
      await page.fill("#identity_secret", secret);
    }
    await Promise.all([page.waitForURL(/saved=settings/), page.locator("form:has(#identity_secret) button").click()]);
  }
  await page.goto("/lab/voicollo");
  for (const box of await page.locator("input[name=switch]").all()) {
    const value = await box.getAttribute("value");
    await box.setChecked(switches.includes(value ?? ""));
  }
  await Promise.all([page.waitForURL(/saved=switches/), page.locator(".lab-switches + button").click()]);
}

test.describe("widget identity (M3.1, docs/03 §1.2)", () => {
  test("logged out there is no token; logged in, the customer's claims are signed with the secret", async ({
    page,
  }) => {
    expect(await tokenOn(page)).toBeNull();
    await labLogin(page);
    await labIdentity(page, { secret: SECRET });
    try {
      await loginAs(page, "Батболд Ганбаатар");
      const token = await tokenOn(page, "/catalog/emegtei");
      expect(token).toBeTruthy();
      const { header, payload, signedBy } = decode(token!);
      expect(header).toEqual({ alg: "HS256", typ: "JWT" });
      expect(Object.keys(payload)).toEqual(["sub", "name", "email", "phone", "iat", "exp"]);
      expect(payload).toMatchObject({
        sub: "cust_01JE7Q9N0K2M6Y",
        name: "Батболд Ганбаатар",
        email: "batbold@example.mn",
        phone: "99000012",
      });
      expect(payload.exp - payload.iat).toBe(3600);
      expect(Math.abs(payload.iat - Date.now() / 1000)).toBeLessThan(120);
      expect(signedBy(SECRET)).toBe(true);
      // The secret itself never reaches the browser.
      expect(await page.content()).not.toContain(SECRET);
      // The widget (the stub here) reads the claims when it boots.
      const state = (await voicolloState(page)) as unknown as { claims: { name: string } };
      expect(state.claims.name).toBe("Батболд Ганбаатар");

      // Logging out is a full page load: the next page carries no token.
      await page.goto("/account");
      await Promise.all([
        page.waitForURL((url) => url.pathname === "/"),
        page.locator("form[action='/api/auth/logout'] button").click(),
      ]);
      expect(await page.locator("script[data-key]").getAttribute("data-identity-token")).toBeNull();
    } finally {
      await labIdentity(page, { secret: null });
    }
  });

  test("lab switches break the token on purpose, and the preview says what Voicollo will do", async ({ page }) => {
    await labLogin(page);
    await labIdentity(page, { secret: SECRET });
    try {
      await loginAs(page, "Батболд Ганбаатар");
      await page.goto("/lab/voicollo");
      await expect(page.getByTestId("identity-verdict")).toHaveAttribute("data-verdict", "ok");

      await labIdentity(page, { switches: ["expired"] });
      await expect(page.getByTestId("identity-verdict")).toHaveAttribute("data-verdict", "expired");
      const expired = decode((await tokenOn(page))!);
      expect(expired.payload.exp).toBeLessThan(Date.now() / 1000);
      expect(expired.signedBy(SECRET)).toBe(true);

      await labIdentity(page, { switches: ["wrong_secret"] });
      await expect(page.getByTestId("identity-verdict")).toHaveAttribute("data-verdict", "bad_signature");
      expect(decode((await tokenOn(page))!).signedBy(SECRET)).toBe(false);

      await labIdentity(page, { switches: ["no_email", "no_phone"] });
      expect(Object.keys(decode((await tokenOn(page))!).payload)).toEqual(["sub", "name", "iat", "exp"]);

      await labIdentity(page, { switches: ["omit"] });
      await expect(page.getByTestId("identity-preview-none")).toBeVisible();
      expect(await tokenOn(page)).toBeNull();
    } finally {
      await labIdentity(page, { secret: null, switches: [] });
    }
  });

  test("/lab/voicollo shows the origin to add, whose identity went out, and stays accessible", async ({ page }) => {
    await loginAs(page, "Сараа Дорж");
    await page.goto("/");
    await voicolloState(page);
    await page.waitForTimeout(300); // the context report is a beacon
    await labLogin(page);
    await page.goto("/lab/voicollo");
    await expect(page.getByTestId("origin")).toHaveText("http://localhost:3200");
    await expect(page.getByTestId("voicollo-context")).toContainText("Сараа Дорж");
    await expect(page.getByTestId("secret-source")).toContainText("Тохируулаагүй");
    await expectAccessible(page);
  });

  test("the settings route refuses cross-site and anonymous posts, and bad values", async ({ page, request }) => {
    const origin = "http://localhost:3200";
    expect(
      (await request.post("/api/lab/voicollo", { form: { action: "switches" }, headers: { origin } })).status(),
    ).toBe(401);
    expect(
      (
        await request.post("/api/lab/voicollo", {
          form: { action: "switches" },
          headers: { origin: "https://evil.example" },
        })
      ).status(),
    ).toBe(403);
    await labLogin(page);
    await page.goto("/lab/voicollo");
    await page.fill("#identity_secret", "too short");
    await page.locator("form:has(#identity_secret) button").click();
    await expect(page).toHaveURL(/error=identity_secret/);
    await expect(page.locator(".form-alert")).toContainText("16");
  });
});

/** /lab/voicollo's settings form: only the fields given are changed. */
async function labSettings(page: Page, fields: { api_url?: string; widget_url?: string; widget_key?: string }) {
  await page.goto("/lab/voicollo");
  for (const [name, value] of Object.entries(fields)) await page.fill(`#${name}`, value);
  await page.locator("form:has(#widget_url) button[type=submit]").click();
}

/** /lab's widget mode: "auto" puts the real widget on the pages once there is a key. */
async function widgetModeTo(page: Page, mode: "auto" | "stub") {
  await page.goto("/lab");
  await page.selectOption("#widget_mode", mode);
  await Promise.all([page.waitForURL(/saved=1/), page.click("form[action='/api/lab/settings'] button[type=submit]")]);
}

test.describe("where the widget comes from (D-070)", () => {
  test("from Voicollo's widget address, not from the API address; /lab can point it elsewhere", async ({ page }) => {
    // Nothing leaves this machine: the real addresses are answered here, and counted.
    const fetched: string[] = [];
    await page.route(/^https:\/\/(api\.voicollo\.com|cdn\.voicollo\.test)\//, (route) => {
      fetched.push(route.request().url());
      return route.fulfill({ status: 200, contentType: "application/javascript", body: "/* stand-in */" });
    });
    await labLogin(page);
    try {
      // The Public API's address as Voicollo shows it, which used to give
      // https://app.voicollo.com/public-api/v1/widget.js (a 404).
      await labSettings(page, { api_url: "https://app.voicollo.com/public-api/v1", widget_key: "pk_test_e2e" });
      await expect(page).toHaveURL(/saved=settings/);
      await widgetModeTo(page, "auto");
      await page.goto("/lab/voicollo");
      await expect(page.getByTestId("voicollo-widget")).toHaveAttribute("data-state", "live");
      await expect(page.getByTestId("widget-src")).toHaveText("https://api.voicollo.com/widget.js");
      await expect(page.getByTestId("widget-url-source")).toHaveText("Voicollo-ийн өөрийн хаяг");

      await page.goto("/");
      await expect(page.locator('script[data-key="pk_test_e2e"]')).toHaveAttribute(
        "src",
        "https://api.voicollo.com/widget.js",
      );
      await expect.poll(() => fetched).toContain("https://api.voicollo.com/widget.js");
      expect(fetched.some((url) => url.includes("/public-api/"))).toBe(false);

      // Another address, saved in the lab; one that is not https is refused.
      await labSettings(page, { widget_url: "ftp://cdn.voicollo.test/widget.js" });
      await expect(page).toHaveURL(/error=widget_url/);
      await expect(page.locator(".form-alert")).toContainText("https://");
      await labSettings(page, { widget_url: "https://cdn.voicollo.test/widget.js" });
      await expect(page).toHaveURL(/saved=settings/);
      await expect(page.getByTestId("widget-url-source")).toHaveText("Лабд хадгалсан");
      await page.goto("/");
      await expect(page.locator('script[data-key="pk_test_e2e"]')).toHaveAttribute(
        "src",
        "https://cdn.voicollo.test/widget.js",
      );
      await expect.poll(() => fetched).toContain("https://cdn.voicollo.test/widget.js");
    } finally {
      // Back to the stub with nothing saved, for the other tests.
      await labSettings(page, { api_url: "", widget_url: "", widget_key: "" });
      await widgetModeTo(page, "stub");
    }
  });
});
