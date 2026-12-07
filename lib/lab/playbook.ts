import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";

/*
 * docs/05's playbook as a run sheet in /lab/scenarios (M4): every row with its steps and
 * what to expect, read from the document itself so the two never drift, and — where the
 * site can set it — the starting state in one click, plus the page to open.
 */

export type PlaybookRow = { id: string; scenario: string; steps: string; expected: string };
export type PlaybookSection = { letter: string; title: string; rows: PlaybookRow[] };

const PLAYBOOK_FILE = path.join("docs", "05-test-playbook.md");

/**
 * `| W-01 | Name | Steps | Expected |` rows under `## A. Title` headings. Each table's
 * header row names its columns (section L has no Steps), so cells are taken by name.
 */
export function parsePlaybook(markdown: string): PlaybookSection[] {
  const sections: PlaybookSection[] = [];
  let columns: string[] = [];
  const split = (line: string) =>
    line
      .replace(/^\|/, "")
      .replace(/\|\s*$/, "")
      .split(" | ")
      .map((c) => c.trim());
  for (const line of markdown.split("\n")) {
    const heading = /^## ([A-Z])\. (.+)$/.exec(line);
    if (heading) {
      sections.push({ letter: heading[1]!, title: heading[2]!.trim(), rows: [] });
      columns = [];
      continue;
    }
    if (/^\| Id \|/.test(line)) {
      columns = split(line).map((c) => c.toLowerCase());
      continue;
    }
    if (!/^\| [A-Z]-\d{2} \|/.test(line) || !sections.length || !columns.length) continue;
    const cells = split(line);
    const cell = (name: string) => {
      const i = columns.indexOf(name);
      return i >= 0 ? (cells[i] ?? "") : "";
    };
    sections
      .at(-1)!
      .rows.push({ id: cell("id"), scenario: cell("scenario"), steps: cell("steps"), expected: cell("expected") });
  }
  return sections.filter((s) => s.rows.length > 0);
}

let cached: PlaybookSection[] | null = null;

export function playbook(): PlaybookSection[] {
  if (cached) return cached;
  try {
    cached = parsePlaybook(readFileSync(path.join(process.cwd(), PLAYBOOK_FILE), "utf8"));
  } catch {
    cached = [];
  }
  return cached;
}

/** A one-click starting state: a scenario the site sets (POST /api/lab/scenarios) or a page to open. */
export type Shortcut =
  | { kind: "action"; label: { mn: string; en: string }; fields: Record<string, string> }
  | { kind: "link"; label: { mn: string; en: string }; href: string };

const act = (mn: string, en: string, fields: Record<string, string>): Shortcut => ({
  kind: "action",
  label: { mn, en },
  fields,
});
const go = (mn: string, en: string, href: string): Shortcut => ({ kind: "link", label: { mn, en }, href });

const PRODUCT = "/product/goviin-noolooran-tsamts";
const newVisitor = act("Шинэ зочин", "New visitor", { scenario: "new-visitor" });
const login = (persona: string, name: string) =>
  act(`${name} болж нэвтрэх`, `Log in as ${name}`, { scenario: "login", persona });
const cart = (value: number) =>
  act(`Сагс ${value.toLocaleString("en-US")}₮`, `Cart ${value.toLocaleString("en-US")}₮`, {
    scenario: "fill-cart",
    target: String(value),
  });
const identity = (s: string, mn: string, en: string) => act(mn, en, { scenario: "identity", switch: s });
const identityOff = identity("none", "Токеныг засах", "Fix the token");
const feed = (mode: string, mn: string, en: string) => act(mn, en, { scenario: "feed", mode });
const lab = go("/lab", "/lab", "/lab");

/** What the site can do for each playbook row. Rows that happen only in Voicollo have none. */
export const SHORTCUTS: Record<string, Shortcut[]> = {
  "W-01": [newVisitor, go("Нүүр", "Home", "/"), lab],
  "W-02": [go("Нүүр", "Home", "/")],
  "W-03": [go("Нүүр", "Home", "/")],
  "W-04": [go("Бараа", "Product", PRODUCT)],
  "W-05": [go("Бараа", "Product", PRODUCT)],
  "W-06": [go("Нүүр", "Home", "/")],
  "W-07": [go("Бараа", "Product", PRODUCT)],
  "W-08": [lab],
  "W-09": [lab, go("Домэйн", "Origin", "/lab/voicollo")],
  "I-01": [login("batbold", "Батболд")],
  "I-02": [go("Бүртгэл", "Account", "/account")],
  "I-03": [identity("wrong_secret", "Буруу нууцаар гарын үсэг", "Sign with a wrong secret"), identityOff],
  "I-04": [identity("expired", "Хугацаа дууссан токен", "Expired token"), identityOff],
  "I-05": [login("temuulen", "Тэмүүлэн")],
  "I-06": [login("batbold", "Батболд")],
  "I-07": [
    go("Бүртгэх унтраалга", "Signup switch", "/lab/voicollo#public-api"),
    go("Бүртгүүлэх", "Sign up", "/signup"),
  ],
  "P-01": [newVisitor, go("Бараа", "Product", PRODUCT)],
  "P-02": [cart(160_000), cart(140_000)],
  "P-03": [go("Сагс", "Cart", "/cart"), lab],
  "P-04": [cart(250_000), go("Захиалга", "Checkout", "/checkout")],
  "P-05": [newVisitor],
  "P-06": [go("Хямдрал", "Sale", "/sale")],
  "P-07": [go("Үйлчилгээ", "Services", "/services")],
  "C-01": [go("Экспорт", "Exports", "/admin/export")],
  "C-02": [go("Экспорт", "Exports", "/admin/export")],
  "C-03": [go("Экспорт", "Exports", "/admin/export")],
  "C-04": [go("Фийд", "Feeds", "/lab/feeds")],
  "C-05": [go("Фийд", "Feeds", "/lab/feeds")],
  "C-06": [go("Хувийн фийд", "Private feed", "/lab/feeds#private")],
  "C-07": [
    feed("html", "Фийд: HTML", "Feed: HTML"),
    feed("empty", "Фийд: хоосон", "Feed: empty"),
    feed("half", "Фийд: хагас", "Feed: half"),
    feed("none", "Фийдийг засах", "Fix the feed"),
  ],
  "C-08": [go("Бараа", "Products", "/admin/products")],
  "C-09": [go("WooCommerce", "WooCommerce", "/lab/woo")],
  "C-10": [go("Барааг засах", "Edit a product", "/admin/products/3")],
  "C-11": [go("WooCommerce", "WooCommerce", "/lab/woo")],
  "C-12": [go("Синк", "Sync", "/admin/sync")],
  "C-13": [go("Экспорт", "Exports", "/admin/export")],
  "K-03": [go("Аналитик", "Analytics", "/lab/analytics")],
  "O-06": [go("Чатын захиалга", "Chat orders", "/admin/voicollo-orders")],
  "O-08": [go("Чатын захиалга", "Chat orders", "/admin/voicollo-orders")],
  "O-10": [go("Шуудан", "Outbox", "/lab/outbox")],
  "T-01": [go("Хэрэгслийн дуудлага", "Tool calls", "/lab/tool-calls")],
  "T-02": [go("Хэрэгслийн дуудлага", "Tool calls", "/lab/tool-calls")],
  "T-03": [go("Хэрэгслийн дуудлага", "Tool calls", "/lab/tool-calls")],
  "T-04": [go("Хэрэгслийн дуудлага", "Tool calls", "/lab/tool-calls")],
  "T-05": [go("Хэрэгслийн дуудлага", "Tool calls", "/lab/tool-calls")],
  "T-06": [go("Хэрэгслийн дуудлага", "Tool calls", "/lab/tool-calls")],
  "T-07": [go("Хэрэгслийн дуудлага", "Tool calls", "/lab/tool-calls")],
  "T-08": [go("Хэрэгслийн дуудлага", "Tool calls", "/lab/tool-calls")],
  "T-09": [go("Хэрэгслийн дуудлага", "Tool calls", "/lab/tool-calls")],
  "T-10": [go("Хэрэгслийн дуудлага", "Tool calls", "/lab/tool-calls")],
  "T-11": [go("Токен солих", "Rotate the token", "/lab/tool-calls")],
  "N-01": [go("Уншилт", "Crawl log", "/lab/analytics#crawl"), go("Тохиргоо", "Setup", "/lab/setup")],
  "N-02": [go("Буцаалт", "Returns page", "/help/butsaalt")],
  "N-03": [
    act("Буцаалтын журмыг засах", "Edit the return policy", { scenario: "return-policy", action: "edit" }),
    act("Сэргээх", "Restore", { scenario: "return-policy", action: "restore" }),
  ],
  "N-04": [
    act("Хуудас хасах", "Retire the page", { scenario: "retire", topic: "belgiin-kart", action: "retire" }),
    act("Буцааж нэмэх", "Bring it back", { scenario: "retire", topic: "belgiin-kart", action: "restore" }),
  ],
  "N-05": [
    go("Үнийн жагсаалт", "Price list", "/media/docs/tal-une-2026.pdf"),
    go("Арчилгааны заавар", "Care guide", "/media/docs/tal-archilgaa.docx"),
  ],
  "N-06": [
    go("Эмэгтэй хэмжээ", "Women's sizes", "/media/knowledge/size-chart-women.png"),
    go("Эрэгтэй хэмжээ", "Men's sizes", "/media/knowledge/size-chart-men.png"),
  ],
  "N-07": [go("Тусламж (en)", "Help (en)", "/help?lang=en")],
  "B-01": [go("Үйлчилгээ", "Services", "/services")],
  "B-02": [go("Цаг захиалга", "Bookings", "/admin/bookings")],
  "B-03": [go("Цаг захиалга", "Bookings", "/admin/bookings")],
  "B-05": [go("Цаг захиалга", "Bookings", "/admin/bookings")],
  "H-01": [go("Вебхук", "Webhooks", "/lab/webhooks")],
  "H-03": [go("Вебхук", "Webhooks", "/lab/webhooks")],
  "X-01": [go("Вебхук", "Webhooks", "/lab/webhooks")],
  "X-02": [
    act("500 хариулах", "Answer 500", { scenario: "inject", mode: "500" }),
    act("Хэвийн болгох", "Back to normal", { scenario: "inject", mode: "none" }),
  ],
  "X-03": [go("Вебхук", "Webhooks", "/lab/webhooks")],
  "S-01": [cart(250_000), go("Төлбөр", "Payments", "/lab/payments")],
  "S-02": [cart(250_000), go("Захиалга", "Checkout", "/checkout")],
  "S-03": [go("Төлбөр", "Payments", "/lab/payments")],
  "S-06": [go("Шуудан", "Outbox", "/lab/outbox")],
  "S-07": [login("batbold", "Батболд")],
  "S-08": [go("Захиалга хянах", "Track an order", "/order/track")],
};
