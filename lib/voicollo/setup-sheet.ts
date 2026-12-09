import type { Fixtures } from "@/lib/fixtures/load";
import { formatMnt } from "@/lib/i18n/format";
import { TOOLS } from "@/lib/tools/catalog";
import { DEFAULT_WIDGET_SRC } from "./widget-src";

/*
 * docs/03 §11 as copy-paste setup sheets: everything a tester types into Voicollo, with
 * every value taken from the fixtures or the site's own addresses, so nothing is typed
 * from memory (docs/01 §M4: "a tester sets up Voicollo from the sheets alone").
 * `pnpm setup-sheet` writes docs/VOICOLLO-SETUP.md with the example domain; /lab/setup
 * renders the same sheets with the running server's SITE_URL.
 */

export const EXAMPLE_SITE = "https://shop-test.example.mn";

/** docs/03 §1.1: the widget theme that sits naturally on ТАЛ. */
export const WIDGET_THEME = {
  accent: "#B8875A",
  header: "#1B1A24",
  theme: "auto",
  font: "Manrope",
  corners: "square",
  launcher: "Асуух",
  questions: [
    "Хүргэлт хэд хоног вэ?",
    "Хэмжээгээ яаж сонгох вэ?",
    "Буцаалт хэрхэн хийх вэ?",
    "Дэлгүүр хэдэн цагт хаадаг вэ?",
  ],
} as const;

/** docs/03 §1.5: the proactive rules, each with a page to test it on. */
export const PROACTIVE_RULES = [
  {
    id: "R1",
    name: "Size help",
    conditions: "Page `/product/*` · 30 s",
    words: "Хэмжээ сонгоход туслах уу? Өндөр, жингээ хэлбэл тохирохыг санал болгоё.",
    frequency: "once a visit",
    test: "any product page",
  },
  {
    id: "R2",
    name: "Free delivery reached",
    conditions: "Page `/cart` · cart ≥ 150,000₮",
    words: "Таны захиалга үнэгүй хүргэгдэнэ. Асуух зүйл байвал бичээрэй.",
    frequency: "once a day",
    test: "`/cart` with ≥ 150,000₮",
  },
  {
    id: "R3",
    name: "Checkout doubt",
    conditions: "Page `/checkout` · about to leave",
    words: "Төлбөр дээр асуудал гарсан уу? Бид туслая.",
    frequency: "once a visit",
    test: "`/checkout`, mouse out of the top",
  },
  {
    id: "R4",
    name: "Welcome",
    conditions: "Page `/` · new visitor · 8 s",
    words: "Сайн байна уу! ТАЛ-ын шинэ цуглуулгатай танилцахад туслах уу?",
    frequency: "once per visitor",
    test: "`/` in a fresh browser",
  },
  {
    id: "R5",
    name: "Welcome back",
    conditions: "Page `/` · returning visitor · 5 s",
    words: "Дахин тавтай морил! Өмнөх захиалгынхаа талаар асуух уу?",
    frequency: "once a day",
    test: "`/` on a second visit",
  },
  {
    id: "R6",
    name: "Sale browser",
    conditions: "Page `/sale` · scrolled 60%",
    words: "Хямдралын хэмжээ дуусахаас өмнө захиалаарай. Тохирох хэмжээг олоход туслах уу?",
    frequency: "once a visit",
    test: "`/sale`, scroll down",
  },
  {
    id: "R7",
    name: "Booking nudge",
    conditions: "Page `/services*` · 15 s",
    words: "Стилисттэй уулзах цаг авах уу? Сул цагуудыг харуулъя.",
    frequency: "once a visit",
    test: "`/services`",
  },
  {
    id: "R8",
    name: "Big cart",
    conditions: "Page `*` · cart ≥ 600,000₮ · 20 s",
    words: "Том захиалгад зөвлөгөө хэрэгтэй юу? Манай ажилтан холбогдоно.",
    frequency: "once per visitor",
    test: "any page with a big cart",
  },
] as const;

/** docs/03 §3 and §11.3. */
export const ORDER_SETUP = {
  sellingMode: "Захиалга авна",
  bank: { name: "Тест банк", account: "5000 123 456", holder: "ТАЛ ХХК", hours: 24 },
  largeOrderMnt: 1_500_000,
} as const;

/** docs/03 §6.2: what goes into Voicollo's Documents and Pictures. */
export const KNOWLEDGE_FILES = {
  documents: [
    { path: "/media/docs/tal-une-2026.pdf", what: "Price list" },
    { path: "/media/docs/tal-archilgaa.docx", what: "Care guide" },
    { path: "/media/docs/tal-faq.md", what: "FAQ" },
  ],
  pictures: [
    { path: "/media/knowledge/size-chart-women.png", what: "Women's size chart", tags: "хэмжээ, size-chart, эмэгтэй" },
    { path: "/media/knowledge/size-chart-men.png", what: "Men's size chart", tags: "хэмжээ, size-chart, эрэгтэй" },
    { path: "/media/knowledge/care-symbols.png", what: "Care symbols", tags: "арчилгаа, угаах" },
    { path: "/media/knowledge/store-map.png", what: "Store map", tags: "хаяг, газрын зураг, дэлгүүр" },
  ],
} as const;

const DAY_GROUPS = [
  { label: "Mon–Fri", days: [1, 2, 3, 4, 5] },
  { label: "Sat", days: [6] },
  { label: "Sun", days: [0] },
] as const;

const cell = (s: string) => s.replace(/\|/g, "\\|");
const table = (head: string[], rows: string[][]) =>
  [
    `| ${head.join(" | ")} |`,
    `| ${head.map(() => "---").join(" | ")} |`,
    ...rows.map((r) => `| ${r.map(cell).join(" | ")} |`),
  ].join("\n");

export function setupSheet(f: Fixtures, siteUrl: string = EXAMPLE_SITE): string {
  const site = siteUrl.replace(/\/+$/, "");
  const staffName = new Map(f.staff.map((s) => [s.slug, s.name]));
  const shifts = (slug: string, days: readonly number[]) => {
    const s = f.staff.find((x) => x.slug === slug)!;
    const parts = s.shifts.filter((sh) => days.every((d) => sh.days.includes(d))).map((sh) => `${sh.from}–${sh.to}`);
    return parts.length ? parts.join(", ") : "off";
  };
  const areas = f.delivery.areas;
  const rules = f.delivery.rules;
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const deliveryDays =
    rules.days.length === 6 && !rules.days.includes(0) ? "Mon–Sat" : rules.days.map((d) => weekdays[d]).join(", ");
  const closed = f.calendar.closed.map((c) => `${c.date} (${c.reason.mn})`);
  const staffOff = f.staff.flatMap((s) => s.days_off.map((d) => `${s.name} — ${d}`));

  return `# Voicollo setup sheets — ТАЛ

Generated from the fixtures by \`pnpm setup-sheet\` (\`lib/voicollo/setup-sheet.ts\`); do not edit by hand.
\`/lab/setup\` shows the same sheets with the running server's address in place of \`${EXAMPLE_SITE}\`.
Follow docs/03 §11 in a **dedicated test workspace**, top to bottom; every value below is copied, never typed
from memory. Secrets go into the site's \`/lab\` pages, never into chat or this file.

Site: \`${site}\`

## 1. Channel — web widget

Суваг → Web widget → **Үүсгэх**, then Тохиргоо:

${table(
  ["Setting", "Value"],
  [
    ["Allowed origins", `\`${site}\``],
    ["Accent colour", `\`${WIDGET_THEME.accent}\``],
    ["Header colour", `\`${WIDGET_THEME.header}\``],
    ["Theme", WIDGET_THEME.theme],
    ["Font", WIDGET_THEME.font],
    ["Corners", WIDGET_THEME.corners],
    ["Launcher label", `«${WIDGET_THEME.launcher}»`],
    ["Logo", `\`${site}/media/brand/tal-mark.png\``],
    ["Quick questions", WIDGET_THEME.questions.map((q) => `«${q}»`).join(" · ")],
  ],
)}

Then, in the site:

1. Copy the widget's public key (\`pk_…\`) into \`${site}/lab/voicollo\` → widget key. The API address there is
   Voicollo's \`PUBLIC_API_URL\`, with or without \`/public-api/v1\`. The widget script comes from
   \`${DEFAULT_WIDGET_SRC}\` unless the widget address there says otherwise.
2. Танигдсан харилцагчийн түлхүүр → **Харуулах**; paste it into \`${site}/lab/voicollo\` → identity secret.

### Proactive messages (Идэвхтэй мессеж)

Up to 10 rules, checked in order. Add these eight:

${table(
  ["#", "Name", "Conditions", "Words (mn)", "Frequency", "Test page"],
  PROACTIVE_RULES.map((r) => [r.id, r.name, r.conditions, r.words, r.frequency, r.test]),
)}

## 2. Catalog

One path per run (each has its own playbook scenario):

- **Excel:** download \`tal-catalog.xlsx\` from \`${site}/admin/export\` → Бүтээгдэхүүн → Excel → Excel-ээс оруулах.
- **JSON feed:** Эх сурвалж → Бүтээгдэхүүний файл → \`${site}/feeds/products.json\` (the other feeds are listed in
  \`${site}/lab/feeds\`).
- **WooCommerce:** Эх сурвалж → WooCommerce → shop address \`${site}\`, the read-only keys made in
  \`${site}/lab/woo\`; paste the source card's webhook address and secret back into \`/lab/woo\`.

Ботын дүрэм: show sold-out products **on**; exclude the category **Туршилт**.

## 3. Orders and delivery

${table(
  ["Setting", "Value"],
  [
    ["Selling mode", `**${ORDER_SETUP.sellingMode}**`],
    [
      "Bank transfer",
      `${ORDER_SETUP.bank.name}, account \`${ORDER_SETUP.bank.account}\`, ${ORDER_SETUP.bank.holder}, pay within ${ORDER_SETUP.bank.hours} h`,
    ],
    ["Cash on delivery", "on"],
    ["Large-order threshold", `${formatMnt(ORDER_SETUP.largeOrderMnt)} (handoff reason *high_order_value*)`],
    ["Delivery days", deliveryDays],
    ["Same-day cut-off", `${rules.same_day_cutoff} (central districts)`],
  ],
)}

Delivery areas (the site's checkout and \`get_delivery_quote\` use the same table, \`data/delivery-areas.json\`):

${table(
  ["Area", "Type", "Fee", "Free from", "Note", "Also known as"],
  areas.map((a) => [
    a.name,
    a.type,
    formatMnt(a.fee_mnt),
    a.free_from_mnt ? formatMnt(a.free_from_mnt) : "—",
    a.note.mn,
    a.aliases.length ? a.aliases.join(", ") : "—",
  ]),
)}

## 4. Bookings

Services:

${table(
  ["Service", "Minutes", "Price", "Pause after", "Given by"],
  f.services.map((s) => [
    s.name.mn,
    String(s.minutes),
    formatMnt(s.price_mnt),
    String(s.pause_minutes),
    s.staff.map((slug) => staffName.get(slug) ?? slug).join(", "),
  ]),
)}

Staff hours:

${table(
  ["Staff", ...DAY_GROUPS.map((g) => g.label)],
  f.staff.map((s) => [s.name, ...DAY_GROUPS.map((g) => shifts(s.slug, g.days))]),
)}

Days off — the shop is closed: ${closed.join(", ")}. Staff: ${staffOff.length ? staffOff.join(", ") : "none"}.

Rules: 15-minute steps, 2 hours' notice, 30 days ahead, both reminders on.

## 5. Knowledge

1. Мэдлэгийн сан → Вэб сайт → \`${site}\`, **Бүх сайт**, daily.
2. Documents — download each and upload it:

${table(
  ["File", "Address"],
  KNOWLEDGE_FILES.documents.map((d) => [d.what, `\`${site}${d.path}\``]),
)}

3. Pictures — upload each with its tags:

${table(
  ["Picture", "Address", "Tags"],
  KNOWLEDGE_FILES.pictures.map((p) => [p.what, `\`${site}${p.path}\``, p.tags]),
)}

4. The FAQ can also be pushed from \`${site}/admin/sync\` (an API key with \`knowledge:write\`, section 8): 80 answers,
   the 40 in Mongolian and the same 40 in English, approved, so the bot uses them at once.

## 6. Tools

Хэрэгсэл → add each tool. Base address \`${site}/api/tools/v1\`; header \`Authorization: Bearer <TOOLS_TOKEN>\` with
the token made (and shown once) in \`${site}/lab/tool-calls\`.

${table(
  ["Tool name", "Method & address", "Parameters", "«Бот үүнийг хэзээ ашиглах вэ?»"],
  TOOLS.map((t) => [`\`${t.name}\``, `\`${t.method} ${site}/api/tools/v1${t.path}\``, t.params, t.when]),
)}

## 7. Webhooks

Тохиргоо → Вебхук → \`${site}/api/voicollo/webhook\`, **all events**. Paste the signing secret into
\`${site}/lab/webhooks\`.

## 8. API keys

Тохиргоо → API → create the keys and paste them into \`${site}/lab/voicollo\`:

${table(
  ["Scopes", "Used for"],
  [
    ["`catalog:write` + `knowledge:write`", "catalog push and FAQ push from `/admin/sync`"],
    ["`orders:write`", "chat-order status from `/admin/voicollo-orders`"],
    ["`customers:write`", "the signup switch in `/lab/voicollo`"],
  ],
)}

## 9. SMS gateway

Интеграц → SMS gateway: address \`${site}/api/mock-sms?to={to}&text={text}\` (GET), header \`X-SMS-Key\` with the key made
in \`${site}/lab/outbox\`. Untick "only customers the messenger cannot reach" to see every status text.

## 10. Chat team hours

Ажлын цаг (the chat team's hours, not the stores'): **Mon–Sat 10:00–19:00**, so the start screen says «Ажлын цаг бус»
on Sundays and evenings.

## Check

\`${site}/lab/voicollo\` → the pre-flight check: widget, origin, identity secret, API key and webhook secret all green.
Then start the playbook (docs/05) from \`${site}/lab/scenarios\`.
`;
}
