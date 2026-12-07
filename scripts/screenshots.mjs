/*
 * Review screenshots (docs/PROGRESS.md, working method): each page at 360, 768, 1280 and
 * 1600 px in the day and night themes — night through the system setting, which the site
 * follows — plus the open cart drawer and filter sheet. Each shot is also checked: no
 * sideways scroll; no text or control of pinned (fixed or sticky) site UI in the widget
 * lane, the 96 × 96 corner the launcher uses (docs/02 §5); no console errors. Exits 1 if
 * any check fails.
 *
 *   pnpm shots [label] [--base=http://localhost:3200] [--scale=1] [--full] [--only=product,cart]
 *              [--corner=left]   the widget's other corner (a /lab setting)
 *
 * Needs a running server: `pnpm build && node scripts/e2e-server.mjs` (port 3200).
 * Writes screenshots/<label>/<page>-<width>-<theme>.png and one contact sheet per page,
 * sheet-<page>.png (screenshots/ is not committed).
 */
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const args = process.argv.slice(2);
const option = (name, fallback) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const label = args.find((a) => !a.startsWith("--")) ?? "latest";
const base = option("base", "http://localhost:3200");
const scale = Number(option("scale", "1"));
const only = option("only", null);
const full = args.includes("--full");
const corner = option("corner", "right");

const WIDTHS = [360, 768, 1280, 1600];
const THEMES = ["light", "dark"];

/** Puts one sweater (size S) in the bag; the cart drawer opens. */
async function fillBag(page) {
  await page.goto(`${base}/product/goviin-noolooran-tsamts`);
  await page.locator(".size-chip", { hasText: /^S$/ }).click();
  await page.locator(".buy-add").click();
  await page.locator(".cart-drawer").waitFor();
}

/**
 * A guest's order for the scarf (untracked stock, so shots never sell it out), delivered in
 * Sükhbaatar; returns the order number from the pay or result page it lands on.
 */
async function placeOrder(page, payment) {
  await page.goto(`${base}/product/noolooran-oroolt-classic`);
  await page.locator(".buy-add").click();
  await page.locator(".cart-drawer").waitFor();
  await page.goto(`${base}/checkout`);
  await page.fill("#co-phone", `9900${2000 + Math.floor(Math.random() * 8000)}`);
  await page.fill("#co-name", "Туршилт Хэрэглэгч");
  const next = () =>
    page.locator(".checkout-step[data-active] .step-nav").getByRole("button", { name: "Үргэлжлүүлэх" }).click();
  await next();
  await page.selectOption("#co-areaId", "sukhbaatar");
  await page.fill("#co-building", "Энхтайваны өргөн чөлөө 1");
  await next();
  await page.locator(`input[name=payment][value=${payment}]`).check();
  await next();
  await page.getByRole("button", { name: /Захиалга баталгаажуулах/ }).click();
  await page.waitForURL(/\/checkout\/(pay|result)\/TAL-/);
  return new URL(page.url()).pathname.split("/").pop();
}

async function labLogin(page) {
  await page.goto(`${base}/lab/login?next=/lab`);
  await page.fill("#passcode", process.env.E2E_LAB_PASSCODE ?? "tal-lab-e2e");
  await Promise.all([page.waitForURL(/\/lab(\?|$)/), page.click("button[type=submit]")]);
}

/** Logs in through the persona picker, as testers do (docs/04 §5). */
async function loginPersona(page, persona = "Батболд Ганбаатар") {
  await page.goto(`${base}/login`);
  await page.locator(".persona", { hasText: persona }).click();
  await page.waitForURL(/\/account$/);
}

const PAGES = [
  { name: "home", path: "/" },
  { name: "catalog", path: "/catalog/emegtei" },
  {
    name: "filters",
    path: "/catalog/emegtei",
    widths: [360, 768],
    after: async (page) => {
      await page.locator(".filter-open").click();
      await page.locator(".filter-panel[data-open]").waitFor();
    },
  },
  { name: "product", path: "/product/goviin-noolooran-tsamts" },
  { name: "drawer", path: "/product/goviin-noolooran-tsamts", after: fillBag },
  { name: "cart", path: "/cart", before: fillBag },
  { name: "search", path: "/search?q=oroolt" },
  { name: "help", path: "/help/khurgelt" },
  { name: "journal", path: "/journal/noolooryn-zereglel" },
  { name: "stores", path: "/stores" },
  { name: "about-en", path: "/about?lang=en" },
  { name: "checkout", path: "/checkout", before: fillBag },
  { name: "login", path: "/login" },
  { name: "signup", path: "/signup" },
  // M2.2: the account area, as Батболд (orders, addresses, wishlist from the fixtures).
  { name: "account", before: async (page) => (await loginPersona(page), "/account") },
  { name: "account-orders", before: async (page) => (await loginPersona(page), "/account/orders") },
  {
    name: "account-order",
    before: async (page) => {
      await loginPersona(page);
      await page.goto(`${base}/account/orders`);
      return await page.locator(".order-row").first().getAttribute("href");
    },
  },
  { name: "account-addresses", before: async (page) => (await loginPersona(page), "/account/addresses") },
  { name: "account-profile", before: async (page) => (await loginPersona(page), "/account/profile") },
  { name: "account-wishlist", before: async (page) => (await loginPersona(page), "/account/wishlist") },
  { name: "forgot-password", path: "/forgot-password" },
  // M2.4: `before` returns the path when it depends on the order it placed.
  { name: "pay-qpay", before: async (page) => `/checkout/pay/${await placeOrder(page, "qpay")}` },
  { name: "pay-card", before: async (page) => `/checkout/pay/${await placeOrder(page, "card")}` },
  { name: "pay-transfer", before: async (page) => `/checkout/pay/${await placeOrder(page, "transfer")}` },
  {
    name: "result-paid",
    before: async (page) => {
      const number = await placeOrder(page, "card");
      await page.locator(".test-card", { hasText: "4242" }).getByRole("button").click();
      await page.locator(".card-form button[type=submit]").click();
      await page.waitForURL(/\/checkout\/result\//);
      return `/checkout/result/${number}`;
    },
  },
  { name: "track", before: async (page) => `/order/track?number=${await placeOrder(page, "cod")}` },
  // M3.8: the console's overview, scenarios, analytics and reset — phones too, since a
  // tester may watch /lab on a phone while chatting on a computer.
  {
    name: "lab",
    lane: false, // /lab never loads the widget (docs/03 §1.1)
    before: async (page) => {
      await loginPersona(page); // so the context names an identity
      await page.goto(`${base}/cart`);
      await page.waitForTimeout(400);
      await page.goto(`${base}/feeds/stock.json`); // so there is a request to list
      await labLogin(page);
      return "/lab";
    },
  },
  {
    name: "lab-scenarios",
    lane: false,
    before: async (page) => (await labLogin(page), "/lab/scenarios"),
  },
  {
    name: "lab-analytics",
    widths: [360, 768, 1280, 1600],
    lane: false,
    before: async (page) => {
      for (const medium of ["telegram", "web", "messenger"])
        await page.goto(`${base}/product/goviin-noolooran-tsamts?utm_source=chatbridge&utm_medium=${medium}`);
      await labLogin(page);
      return "/lab/analytics";
    },
  },
  {
    name: "lab-setup",
    widths: [360, 1280],
    lane: false,
    before: async (page) => (await labLogin(page), "/lab/setup"),
  },
  {
    name: "lab-reset",
    widths: [360, 1280],
    lane: false,
    before: async (page) => (await labLogin(page), "/lab/reset"),
  },
  {
    name: "lab-voicollo",
    widths: [768, 1280, 1600],
    lane: false, // /lab never loads the widget (docs/03 §1.1)
    before: async (page) => {
      await loginPersona(page); // so the context and the preview show an identity
      await page.goto(`${base}/`);
      await labLogin(page);
      return "/lab/voicollo";
    },
  },
  {
    name: "lab-feeds",
    widths: [768, 1280, 1600],
    lane: false, // /lab never loads the widget (docs/03 §1.1)
    before: async (page) => {
      await page.goto(`${base}/feeds/stock.json`); // so there is a read to list
      await labLogin(page);
      return "/lab/feeds";
    },
  },
  {
    name: "lab-woo",
    widths: [768, 1280, 1600],
    lane: false, // /lab never loads the widget (docs/03 §1.1)
    before: async (page) => (await labLogin(page), "/lab/woo"),
  },
  {
    name: "lab-tool-calls",
    widths: [768, 1280, 1600],
    lane: false, // /lab never loads the widget (docs/03 §1.1)
    before: async (page) => (await labLogin(page), "/lab/tool-calls"),
  },
  {
    name: "lab-webhooks",
    widths: [768, 1280, 1600],
    lane: false, // /lab never loads the widget (docs/03 §1.1)
    before: async (page) => (await labLogin(page), "/lab/webhooks"),
  },
  ...["admin", "admin-products", "admin-product", "admin-orders", "admin-sync", "admin-export"].map((name) => ({
    name,
    widths: [768, 1280, 1600],
    lane: false, // /admin never loads the widget, like /lab
    before: async (page) => {
      await labLogin(page);
      return {
        admin: "/admin",
        "admin-products": "/admin/products",
        "admin-product": "/admin/products/3",
        "admin-orders": "/admin/orders",
        "admin-sync": "/admin/sync",
        "admin-export": "/admin/export",
      }[name];
    },
  })),
  {
    name: "lab-payments",
    widths: [768, 1280, 1600],
    // /lab never loads the widget (docs/03 §1.1), so it has no lane; checked below instead.
    lane: false,
    before: async (page) => {
      await placeOrder(page, "transfer");
      await labLogin(page);
      return "/lab/payments";
    },
  },
].filter((p) => !only || only.split(",").includes(p.name));

/**
 * Text and controls of pinned (fixed or sticky) site UI in the launcher's corner. Content of
 * a scroll area inside pinned UI may pass under the launcher, as page content does, as long
 * as the area's end scrolls clear — so it is checked again with each such area scrolled to
 * its end, where nothing can move any further.
 */
function laneIntruders(side) {
  // tabindex="-1" only makes a container focusable from script (dialogs); it is not a control.
  const CONTROLS = 'a, button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';
  const lane = 96;
  const x0 = side === "left" ? 0 : innerWidth - lane;
  const hit = (r) =>
    r.width > 0 &&
    r.height > 0 &&
    r.left < x0 + lane &&
    r.right > x0 &&
    r.top < innerHeight &&
    r.bottom > innerHeight - lane;
  const name = (el) =>
    `${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).join(".") : ""}`;
  const visible = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const scrolls = (el) => {
    const { overflowY } = getComputedStyle(el);
    return (overflowY === "auto" || overflowY === "scroll") && el.scrollHeight > el.clientHeight + 1;
  };
  // A sticky box counts only while it is stuck to the window; until then it moves with the page.
  const stuck = (el, style, r) =>
    Math.abs(r.top - Number.parseFloat(style.top)) < 1.5 ||
    Math.abs(innerHeight - r.bottom - Number.parseFloat(style.bottom)) < 1.5;
  const roots = [...document.body.querySelectorAll("*")].filter((el) => {
    if (el.closest("#voicollo-stub")) return false;
    const style = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (!hit(r)) return false;
    return style.position === "fixed" || (style.position === "sticky" && stuck(el, style, r));
  });
  const inScrollArea = (el, root) => {
    for (let a = el; a; a = a.parentElement) {
      if (scrolls(a)) return true;
      if (a === root) return false;
    }
    return false;
  };
  const check = (scrolled) => {
    const found = new Set();
    for (const root of roots) {
      const items = [];
      for (const el of [root, ...root.querySelectorAll(CONTROLS)])
        if (el.matches(CONTROLS) && visible(el)) items.push([el, [el.getBoundingClientRect()], name(el)]);
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent.trim();
        if (!text || !visible(node.parentElement)) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        items.push([
          node.parentElement,
          [...range.getClientRects()],
          `${name(node.parentElement)} «${text.slice(0, 24)}»`,
        ]);
      }
      for (const [el, rects, label] of items)
        if (inScrollArea(el, root) === scrolled && rects.some(hit)) found.add(label);
    }
    return found;
  };
  const found = check(false);
  for (const root of roots)
    for (const el of [root, ...root.querySelectorAll("*")]) if (scrolls(el)) el.scrollTop = el.scrollHeight;
  for (const label of check(true)) found.add(`${label} (at the end of its scroll)`);
  return [...found];
}

const out = path.join(process.cwd(), "screenshots", label);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const problems = [];
for (const spec of PAGES) {
  const files = [];
  for (const theme of THEMES) {
    for (const width of spec.widths ?? WIDTHS) {
      const context = await browser.newContext({
        viewport: { width, height: width < 768 ? 780 : 900 },
        deviceScaleFactor: scale,
        colorScheme: theme,
        reducedMotion: "reduce",
      });
      const page = await context.newPage();
      if (corner === "left")
        await page.addInitScript(() => {
          // As the server renders it when /lab sets the corner; <html> may not exist yet.
          const set = () => document.documentElement.setAttribute("data-widget-corner", "left");
          if (document.documentElement) set();
          else
            new MutationObserver((_, observer) => {
              if (!document.documentElement) return;
              set();
              observer.disconnect();
            }).observe(document, { childList: true });
        });
      const errors = [];
      page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      page.on("pageerror", (e) => errors.push(e.message));
      const placed = spec.before ? await spec.before(page) : undefined;
      await page.goto(`${base}${placed ?? spec.path}`, { waitUntil: "networkidle" });
      if (spec.after) await spec.after(page);
      await page.evaluate(() => document.fonts.ready);
      const where = `${spec.name} ${width} ${theme}${corner === "left" ? " (left corner)" : ""}`;
      const file = path.join(out, `${spec.name}-${width}-${theme}${corner === "left" ? "-left" : ""}.png`);
      await page.screenshot({ path: file, fullPage: full });
      if (corner === "left" && (await page.evaluate(() => document.documentElement.dataset.widgetCorner)) !== "left")
        problems.push(`${where}: the left corner was not applied, so this shot proves nothing about it`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (overflow > 0) problems.push(`${where}: scrolls sideways by ${overflow}px`);
      if (spec.lane === false) {
        // A page exempt from the lane must really have no widget.
        const widget = await page.evaluate(() => Boolean(window.Voicollo || document.getElementById("voicollo-stub")));
        if (widget) problems.push(`${where}: the widget is on a page that should have none`);
      } else {
        const intruders = await page.evaluate(laneIntruders, corner);
        if (intruders.length) problems.push(`${where}: in the widget lane: ${intruders.join(", ")}`);
        // Again further down the page, where sticky UI (buy box, filter column, add bar) is stuck.
        await page.evaluate(() => window.scrollTo(0, Math.min(900, document.documentElement.scrollHeight)));
        await page.waitForTimeout(150);
        const later = await page.evaluate(laneIntruders, corner);
        if (later.length) problems.push(`${where}, scrolled: in the widget lane: ${later.join(", ")}`);
      }
      for (const e of errors) problems.push(`${where}: console: ${e}`);
      files.push(file);
      await context.close();
    }
  }
  // Contact sheet: the eight shots side by side, scaled to one height.
  const height = 520;
  const tiles = await Promise.all(
    files.map(async (f) => {
      const buf = await sharp(f).resize({ height, fit: "inside" }).png().toBuffer();
      return { buf, width: (await sharp(buf).metadata()).width };
    }),
  );
  const gap = 12;
  let left = 0;
  const composite = tiles.map((t) => {
    const item = { input: t.buf, left, top: 0 };
    left += t.width + gap;
    return item;
  });
  await sharp({ create: { width: left - gap, height, channels: 3, background: "#808080" } })
    .composite(composite)
    .png()
    .toFile(path.join(out, `sheet-${spec.name}${corner === "left" ? "-left" : ""}.png`));
  console.info(`shots: ${spec.name} done`);
}
await browser.close();
if (problems.length) {
  console.error(`shots: ${problems.length} problem(s):\n  ${problems.join("\n  ")}`);
  process.exitCode = 1;
} else {
  console.info(`shots: screenshots in ${out}, all checks passed`);
}
