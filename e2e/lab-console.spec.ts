import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, labLogin, voicolloState } from "./helpers";

/*
 * The /lab console (docs/02 §10.10): status lights, the context sent, the last events,
 * the six scenarios — each one undone again — and /lab/analytics (docs/03 §9).
 */

const ORIGIN = { origin: "http://localhost:3200" };

async function scenario(page: Page, fields: Record<string, string>) {
  return page.request.post("/api/lab/scenarios", { form: { from: "/lab/scenarios", ...fields }, headers: ORIGIN });
}

/** Site-wide scenarios are put back after every test, even a failed one: the other specs read the same site. */
test.afterEach(async ({ page }) => {
  await labLogin(page);
  await scenario(page, { scenario: "feed", mode: "none" });
  await scenario(page, { scenario: "return-policy", action: "restore" });
  await scenario(page, { scenario: "retire", topic: "belgiin-kart", action: "restore" });
  await scenario(page, { scenario: "retire", topic: "gishuunchlel", action: "restore" });
  await scenario(page, { scenario: "identity", switch: "none" });
  await scenario(page, { scenario: "inject", mode: "none" });
});

test.describe("/lab overview", () => {
  test("shows the lights, the context sent and the last requests", async ({ page }) => {
    await page.goto("/");
    await voicolloState(page);
    await page.request.get("/feeds/stock.json");
    await labLogin(page);
    const status = page.getByTestId("voicollo-status");
    // The e2e server's SITE_URL is http://localhost:3200: fine for the stub, not for Voicollo.
    await expect(status.locator("li[data-light]").first()).toHaveAttribute("data-light", "address");
    await expect(status.locator("[data-light=address]")).toHaveAttribute("data-state", "http");
    // No proxy in front: Next's server fills X-Forwarded-For with the connection's own address.
    await expect(page.getByTestId("visitor-address")).toHaveAttribute("data-known", "1");
    await expect(page.getByTestId("visitor-address")).toContainText(/127\.0\.0\.1|::1/);
    await expect(status.locator("[data-light=widget]")).toHaveAttribute("data-state", "ready");
    await expect(status.locator("[data-light=origin]")).toHaveAttribute("data-state", "stub");
    await expect(status.locator("[data-light=lastWebhook]")).toBeVisible();
    await expect(page.getByTestId("last-context")).toContainText("cart_value 0₮");
    await expect(page.getByTestId("last-context")).toContainText("нэргүй зочин");
    const events = page.getByTestId("last-events");
    await expect(events.locator(".lab-event").first()).toContainText("/feeds/stock.json");
    await expect(events.locator(".lab-event").first()).toContainText("200");
    await expectAccessible(page);
  });

  test("/lab/voicollo shows the pre-flight check", async ({ page }) => {
    await labLogin(page);
    await page.goto("/lab/voicollo");
    const lights = page.getByTestId("preflight").locator("li[data-light]");
    await expect(lights).toHaveCount(6);
    await expect(lights.first()).toHaveAttribute("data-light", "address");
    await expect(page.getByTestId("preflight").locator("[data-light=identity]")).toHaveAttribute("data-state", "stub");
  });

  test("behind a tunnel: shows the visitor's address and flags a page opened at another address", async ({ page }) => {
    await labLogin(page);
    // What Cloudflare's edge and cloudflared pass on: the visitor's address last in
    // X-Forwarded-For, and the public host the page was opened at.
    await page.setExtraHTTPHeaders({
      "x-forwarded-for": "198.51.100.1, 203.0.113.7",
      "x-forwarded-host": "warm-felt-river.trycloudflare.com",
      "x-forwarded-proto": "https",
    });
    await page.goto("/lab");
    await expect(page.getByTestId("visitor-address")).toHaveAttribute("data-known", "1");
    await expect(page.getByTestId("visitor-address")).toContainText("203.0.113.7");
    const address = page.getByTestId("voicollo-status").locator("[data-light=address]");
    await expect(address).toHaveAttribute("data-state", "mismatch");
    await expect(address).toHaveAttribute("data-tone", "bad");
    await expect(address).toContainText("https://warm-felt-river.trycloudflare.com");
    await expect(address).toContainText("http://localhost:3200");
    await expectAccessible(page);
  });
});

test.describe("/lab scenarios", () => {
  test("fill the cart to 250,000₮: /cart opens and the widget gets that cart_value", async ({ page }) => {
    await labLogin(page);
    await Promise.all([page.waitForURL(/\/cart$/), page.getByTestId("scenario-fill-cart").click()]);
    const value = (await voicolloState(page)).context.cart_value;
    expect(value).toBeGreaterThanOrEqual(250_000);
    expect(value).toBeLessThan(260_000);
    await page.goto("/lab");
    await expect(page.getByTestId("last-context")).toContainText(`cart_value ${value.toLocaleString("en-US")}₮`);
  });

  test("other cart values come from /lab/scenarios, on the right side of R2's 150,000₮", async ({ page }) => {
    await labLogin(page);
    await page.goto("/lab/scenarios");
    await page.selectOption("#cart-target", "140000");
    await Promise.all([page.waitForURL(/\/cart$/), page.getByTestId("fill-cart").click()]);
    expect((await voicolloState(page)).context.cart_value).toBeLessThan(150_000);
    await page.goto("/lab/scenarios");
    await page.fill("#cart-custom", "160000");
    await Promise.all([page.waitForURL(/\/cart$/), page.locator("#cart-custom").press("Enter")]);
    const value = (await voicolloState(page)).context.cart_value;
    expect(value).toBeGreaterThanOrEqual(160_000);
    await page.goto("/lab/scenarios");
    await expect(page.getByTestId("cart-now")).toContainText(`${value.toLocaleString("en-US")}₮`);
  });

  test("log in as Батболд, then become a new visitor (the console login stays)", async ({ page }) => {
    await labLogin(page);
    await Promise.all([page.waitForURL(/\/account$/), page.getByTestId("scenario-login").click()]);
    await expect(page.locator("main")).toContainText("Батболд");
    await expect(page.locator("script[data-identity-token]")).toHaveCount(1);
    // What the widget remembers a visitor by lives in the browser's storage.
    await page.evaluate(() => localStorage.setItem("widget-visitor", "returning"));
    await page.goto("/lab");
    await Promise.all([page.waitForURL(/\/$/), page.getByTestId("scenario-new-visitor").click()]);
    await expect(page.locator("script[data-identity-token]")).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem("widget-visitor"))).toBeNull();
    await page.goto("/account");
    await expect(page).toHaveURL(/\/login/);
    await page.goto("/lab");
    await expect(page).toHaveURL(/\/lab$/);
    await expect(page.locator("h1")).toBeVisible();
  });

  test("edit the return policy: only its sentence changes, then restore it", async ({ page }) => {
    await labLogin(page);
    await page.goto("/lab/scenarios");
    await Promise.all([page.waitForURL(/done=return-edit/), page.getByTestId("policy-toggle").click()]);
    await expect(page.getByTestId("policy-state")).toHaveAttribute("data-state", "edited");
    await page.goto("/help/butsaalt");
    await expect(page.locator("main")).toContainText("1–2 ажлын өдөрт ирж авна. Үнэгүй.");
    await expect(page.locator("main")).not.toContainText("Төлбөр 5,000₮");
    await expect(page.locator("main")).toContainText("14 хоногийн дотор");
    await page.goto("/lab/scenarios");
    await Promise.all([page.waitForURL(/done=return-restore/), page.getByTestId("policy-toggle").click()]);
    await page.goto("/help/butsaalt");
    await expect(page.locator("main")).toContainText("Төлбөр 5,000₮");
  });

  test("retire a help page: 410, out of the sitemap and the help centre; then back", async ({ page }) => {
    await labLogin(page);
    await Promise.all([page.waitForURL(/done=retire-belgiin-kart/), page.getByTestId("scenario-retire").click()]);
    const gone = await page.request.get("/help/belgiin-kart");
    expect(gone.status()).toBe(410);
    expect(await gone.text()).toContain("Хуудас хасагдсан");
    expect((await page.request.get("/help/belgiin-kart?lang=en")).status()).toBe(410);
    expect(await (await page.request.get("/sitemap.xml")).text()).not.toContain("/help/belgiin-kart<");
    await page.goto("/help");
    await expect(page.locator('main a[href="/help/belgiin-kart"]')).toHaveCount(0);
    await page.goto("/lab/scenarios");
    await expect(page.getByTestId("retire-belgiin-kart")).toHaveAttribute("data-state", "retired");
    await Promise.all([
      page.waitForURL(/done=restore-belgiin-kart/),
      page.getByTestId("retire-belgiin-kart").getByRole("button").click(),
    ]);
    expect((await page.request.get("/help/belgiin-kart")).status()).toBe(200);
    expect(await (await page.request.get("/sitemap.xml")).text()).toContain("/help/belgiin-kart</loc>");
  });

  test("break the feed and fix it", async ({ page }) => {
    await labLogin(page);
    await Promise.all([page.waitForURL(/done=feed-html/), page.getByTestId("scenario-feed").click()]);
    const broken = await page.request.get("/feeds/products.json");
    expect(broken.headers()["content-type"]).toContain("text/html");
    await expect(page.getByTestId("scenario-feed")).toHaveAttribute("data-active", "1");
    await Promise.all([page.waitForURL(/done=feed-fixed/), page.getByTestId("scenario-feed").click()]);
    expect((await page.request.get("/feeds/products.json")).headers()["content-type"]).toContain("application/json");
  });

  test("the scenario route refuses cross-site, anonymous and malformed posts", async ({ page, request }) => {
    const crossSite = await request.post("/api/lab/scenarios", {
      form: { scenario: "feed", mode: "html" },
      headers: { origin: "https://evil.example" },
    });
    expect(crossSite.status()).toBe(403);
    const anonymous = await request.post("/api/lab/scenarios", {
      form: { scenario: "feed", mode: "html" },
      headers: ORIGIN,
    });
    expect(anonymous.status()).toBe(401);
    await labLogin(page);
    expect((await scenario(page, { scenario: "drop-tables" })).status()).toBe(400);
    expect((await scenario(page, { scenario: "retire", topic: "khurgelt" })).status()).toBe(400);
    expect((await scenario(page, { scenario: "fill-cart", target: "5" })).status()).toBe(400);
    expect((await scenario(page, { scenario: "login", persona: "admin" })).status()).toBe(400);
  });

  test("/lab/scenarios is accessible", async ({ page }) => {
    await labLogin(page);
    await page.goto("/lab/scenarios");
    await expectAccessible(page);
  });
});

test.describe("/lab/analytics", () => {
  test("counts a visit from a chat link, by channel and page", async ({ page }) => {
    await labLogin(page);
    await page.goto("/lab/analytics");
    const before = Number((await page.getByTestId("chat-visits").locator("dd").first().textContent()) ?? "0");
    await page.goto("/product/goviin-noolooran-tsamts?utm_source=chatbridge&utm_medium=telegram&utm_campaign=e2e");
    await expect(page.locator("h1")).toBeVisible();
    await page.goto("/lab/analytics");
    await expect(page.getByTestId("visits-total")).toHaveText(String(before + 1));
    await expect(page.getByTestId("recent-visits").locator("tbody tr").first()).toContainText(
      "/product/goviin-noolooran-tsamts",
    );
    await expect(page.getByTestId("by-medium")).toContainText("telegram");
    await expectAccessible(page);
  });
});

test.describe("VoicolloBot's reads (docs/03 §0, N-01)", () => {
  test("robots.txt, the sitemap and pages are logged; a closed path is flagged", async ({ page, playwright }) => {
    const bot = await playwright.request.newContext({
      baseURL: "http://localhost:3200",
      userAgent: "Mozilla/5.0 (compatible; VoicolloBot/1.0)",
    });
    expect((await bot.get("/robots.txt")).status()).toBe(200);
    expect((await bot.get("/sitemap.xml")).status()).toBe(200);
    expect((await bot.get("/help/khurgelt")).status()).toBe(200);
    await bot.get("/cart");
    await bot.dispose();
    await labLogin(page);
    await expect(page.getByTestId("crawl-summary")).toHaveAttribute("data-closed", /[1-9]/);
    await page.goto("/lab/analytics#crawl");
    await expect(page.getByTestId("crawl-robots")).not.toHaveText("уншаагүй");
    await expect(page.getByTestId("crawl-sitemap")).not.toHaveText("уншаагүй");
    await expect(page.getByTestId("crawl-closed")).toContainText("/cart");
    await expect(page.getByTestId("crawl-recent")).toContainText("GET /help/khurgelt");
    await expectAccessible(page);
  });
});

test.describe("the playbook run sheet (docs/05)", () => {
  test("lists every section; a row's shortcut sets its starting state and can be undone", async ({ page }) => {
    await labLogin(page);
    await page.goto("/lab/scenarios");
    const letters = await page
      .locator("details.playbook-section")
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")));
    expect(letters).toEqual("ABCDEFGHIJKL".split("").map((l) => `playbook-${l}`));
    await page.getByTestId("playbook-B").locator("summary").click();
    const row = page.getByTestId("row-I-03");
    await expect(row).toContainText("Wrong secret");
    await Promise.all([page.waitForURL(/done=identity-wrong-secret/), row.getByRole("button").first().click()]);
    await expect(page.getByTestId("scenario-done")).toHaveAttribute("data-done", "identity-wrong-secret");
    await page.goto("/lab/voicollo");
    await expect(page.locator("#identity input[value=wrong_secret]")).toBeChecked();
    await page.goto("/lab/scenarios");
    await page.getByTestId("playbook-B").locator("summary").click();
    await Promise.all([
      page.waitForURL(/done=identity-none/),
      page.getByTestId("row-I-03").getByRole("button", { name: "Токеныг засах" }).click(),
    ]);
    await page.goto("/lab/voicollo");
    await expect(page.locator("#identity input[value=wrong_secret]")).not.toBeChecked();
  });

  test("webhook failure injection from X-02, and the sheet stays accessible with a section open", async ({ page }) => {
    await labLogin(page);
    await page.goto("/lab/scenarios");
    await page.getByTestId("playbook-K").locator("summary").click();
    await Promise.all([
      page.waitForURL(/done=inject-500/),
      page.getByTestId("row-X-02").getByRole("button", { name: "500 хариулах" }).click(),
    ]);
    await page.goto("/lab/webhooks");
    await expect(page.locator('input[name=mode][value="500"]')).toBeChecked();
    await page.goto("/lab/scenarios");
    await page.getByTestId("playbook-L").locator("summary").click();
    await expect(page.getByTestId("row-S-04")).toContainText("Only for Ulaanbaatar districts");
    await expectAccessible(page);
  });
});

test.describe("/lab/setup (docs/03 §11)", () => {
  test("shows the setup sheets with this server's address, and is accessible", async ({ page }) => {
    await labLogin(page);
    await page.goto("/lab/setup");
    const sheet = page.getByTestId("setup-sheet");
    await expect(sheet).toContainText("http://localhost:3200/api/voicollo/webhook");
    await expect(sheet).toContainText("http://localhost:3200/media/docs/tal-une-2026.pdf");
    await expect(sheet).not.toContainText("shop-test.example.mn/api");
    await expect(sheet.locator(".setup-table")).toHaveCount(10);
    // The address light says these values are not usable by Voicollo as they are (plain http).
    await expect(page.getByTestId("setup-address").locator("[data-light=address]")).toHaveAttribute(
      "data-state",
      "http",
    );
    await expectAccessible(page);
  });
});

test.describe("/lab/reset", () => {
  test("resets the data; without an API key the catalog push is off", async ({ page }) => {
    await labLogin(page);
    await page.goto("/lab/reset");
    await expect(page.locator("input[name=push]")).toBeDisabled();
    await Promise.all([page.waitForURL(/reset=done.*push=skipped/), page.getByTestId("reset-data").click()]);
    await expect(page.getByTestId("reset-done")).toContainText("70");
    await expectAccessible(page);
  });
});
