# 03 · Voicollo integration

Every place where ТАЛ and Voicollo meet, with the exact contract. The contracts were read from Voicollo's own
code and user guide (ChatBridge v0.1.43); each one gets a contract test in this repo, and the fixtures note the
Voicollo version they were written against.

## 0. Ground rules

- **Public HTTPS.** Voicollo refuses addresses that resolve into a private network for feeds, the WooCommerce
  source, tools, the crawl, webhooks and product pictures. The WooCommerce source and tools accept only `https://`.
  The site therefore runs on a public HTTPS domain; local work against Voicollo goes through a tunnel.
- **One source of truth.** The site's fixtures ([04 · Mock data](04-mock-data.md)) are the truth. Voicollo's catalog,
  delivery areas, services and FAQ are filled *from* them (import, sync or the setup sheets in §11).
- **A dedicated Voicollo workspace** for testing, so test orders, customers and broadcasts never mix with real ones.
- **Observable.** Every request in either direction is logged to `/lab` with time, status, duration and, for
  signed requests, whether the signature matched.

In the examples, `https://shop-test.example.mn` is the site and `https://api.voicollo.example` is Voicollo's
`PUBLIC_API_URL`.

## 1. Web widget

### 1.1 Embed

The root layout renders the snippet Voicollo gives (Тохиргоо → Суваг → Web widget → Тохиргоо → embed snippet):

```html
<script src="https://api.voicollo.example/widget.js" data-key="pk_live_…" async></script>
```

- Rendered on every storefront page; **not** on `/admin` and `/lab` (so test console clicks never start chats).
- **Allowed origins** in Voicollo: the site's exact origin(s) — `https://shop-test.example.mn`, plus a preview or
  tunnel origin when used. A missing origin makes the widget do nothing; `/lab/voicollo` shows the origin to add.
- Suggested widget theme, to sit naturally on ТАЛ: accent `#B8875A`, header `#1B1A24`, theme *auto*, font
  **Manrope**, square corners, launcher label «Асуух», logo `https://shop-test.example.mn/media/brand/tal-mark.png`,
  quick questions:
  `Хүргэлт хэд хоног вэ?` · `Хэмжээгээ яаж сонгох вэ?` · `Буцаалт хэрхэн хийх вэ?` · `Дэлгүүр хэдэн цагт хаадаг вэ?`

### 1.2 Identity of a logged-in customer

The widget accepts a JWT that **the site's server** signs with the widget's identity secret (Voicollo → widget
Тохиргоо → **Танигдсан харилцагчийн түлхүүр** → Харуулах). Voicollo verifies it with HS256.

```jsonc
// header: { "alg": "HS256", "typ": "JWT" }
{
  "sub": "cust_01JE7Q9N0K2M6Y",   // the site's customer id — stable
  "name": "Батболд Ганбаатар",
  "email": "batbold@example.mn",
  "phone": "99000012",            // 8 digits
  "iat": 1764900000,
  "exp": 1764903600                // one hour; checked by Voicollo when present
}
```

```html
<script src="https://api.voicollo.example/widget.js" data-key="pk_live_…"
        data-identity-token="eyJhbGciOiJIUzI1NiIs…" async></script>
```

- Signed only on the server (`lib/voicollo/identity.ts`); the secret never reaches the browser.
- The widget reads the attribute when it boots, so login and logout do a full page load.
- `/lab` switches for testing: sign with a **wrong secret**, an **expired** token, **no e-mail**, **no phone**;
  and a toggle to omit the token for a logged-in user.

### 1.3 The page API: `window.Voicollo`

```ts
// components/voicollo/bridge.tsx — the only place that talks to the widget
function whenReady(run: () => void) {
  if ((window as any).Voicollo) return run();
  window.addEventListener("voicollo:ready", run, { once: true });
}
whenReady(() => window.Voicollo.setContext({ cart_value: cart.totalMnt }));   // on load and on every cart change
openChat = () => whenReady(() => window.Voicollo.open());                       // site buttons
```

| Site button | Where | Call |
| --- | --- | --- |
| «Стилисттэй зөвлөх» | Product page | `Voicollo.open()` |
| «Цаг захиалах» | Services | `Voicollo.open()` (the bot offers free times; bookings live in chat) |
| «Захиалгын талаар асуух» | Account → order, order tracking | `Voicollo.open()` |
| «Чатаар асуух» | Help centre, 404 page | `Voicollo.open()` |

`cart_value` is an integer in tugrik, the cart total after discounts, before delivery. It is sent on every page
load (also when the cart is empty: `0`) so cart rules always have a value.

### 1.4 Product pages and the «Энэ бараа» card

On a product page the widget's start screen offers «Энэ бараа: <name>» when the page carries Open Graph product
tags. Every product page renders:

```html
<meta property="og:type" content="product">
<meta property="og:title" content="Говийн ноолууран цамц">
<meta property="og:description" content="100% монгол ноолуур, 12 гейж…">
<meta property="og:image" content="https://shop-test.example.mn/media/products/TAL-W-SW-003-1.jpg">
<meta property="og:url" content="https://shop-test.example.mn/product/goviin-noolooran-tsamts">
<meta property="product:price:amount" content="389000">
<meta property="product:price:currency" content="MNT">
<meta property="product:availability" content="in stock">
```

plus JSON-LD `Product` with `Offer`s per variant. Product slugs are Latin transliterations
(`goviin-noolooran-tsamts`), so links survive every channel.

### 1.5 Proactive messages

Rules live in Voicollo (Суваг → Web widget → **Идэвхтэй мессеж**, up to 10, checked in order, one bubble at a
time). Conditions: page path (`*` wildcard, the query string ignored), seconds on the page, scroll depth, about to
leave (computers only), new or returning visitor, cart value (from `setContext`). Frequency: once a visit, once per
visitor, or once a day. Rules are public — never put anything private in them.

The site is laid out so each condition has a page to test it on:

| # | Name | Conditions | Words (mn) | Frequency | Test page |
| --- | --- | --- | --- | --- | --- |
| R1 | Size help | Page `/product/*` · 30 s | Хэмжээ сонгоход туслах уу? Өндөр, жингээ хэлбэл тохирохыг санал болгоё. | once a visit | any product page |
| R2 | Free delivery reached | Page `/cart` · cart ≥ 150,000₮ | Таны захиалга үнэгүй хүргэгдэнэ. Асуух зүйл байвал бичээрэй. | once a day | `/cart` with ≥ 150,000₮ |
| R3 | Checkout doubt | Page `/checkout` · about to leave | Төлбөр дээр асуудал гарсан уу? Бид туслая. | once a visit | `/checkout`, mouse out of the top |
| R4 | Welcome | Page `/` · new visitor · 8 s | Сайн байна уу! ТАЛ-ын шинэ цуглуулгатай танилцахад туслах уу? | once per visitor | `/` in a fresh browser |
| R5 | Welcome back | Page `/` · returning visitor · 5 s | Дахин тавтай морил! Өмнөх захиалгынхаа талаар асуух уу? | once a day | `/` on a second visit |
| R6 | Sale browser | Page `/sale` · scrolled 60% | Хямдралын хэмжээ дуусахаас өмнө захиалаарай. Тохирох хэмжээг олоход туслах уу? | once a visit | `/sale`, scroll down |
| R7 | Booking nudge | Page `/services*` · 15 s | Стилисттэй уулзах цаг авах уу? Сул цагуудыг харуулъя. | once a visit | `/services` |
| R8 | Big cart | Page `*` · cart ≥ 600,000₮ · 20 s | Том захиалгад зөвлөгөө хэрэгтэй юу? Манай ажилтан холбогдоно. | once per visitor | any page with a big cart |

Voicollo counts **Гарсан / Нээсэн / Ярьж эхэлсэн / Захиалга** per rule; the playbook checks each moves.

## 2. Product import — every path Voicollo offers

All paths read the same 70 products; each path has its own scenario in the playbook.

### 2.1 Excel or CSV upload (Бүтээгдэхүүн → Excel → Excel-ээс оруулах)

`/admin/export` downloads, in Voicollo's template columns:

| File | Purpose |
| --- | --- |
| `tal-catalog.xlsx` | The full catalog: one row per variant; rows of one product share **Бүтээгдэхүүний код** |
| `tal-catalog.csv` | The same in UTF-8 CSV |
| `tal-stock-only.xlsx` | Only **Код** and **Үлдэгдэл** — Voicollo must update stock and leave everything else |
| `tal-with-errors.xlsx` | Deliberate mistakes: a missing price, a code belonging to another product, a private picture address, a category six levels deep — to test the preview step |

Columns: `Код, Бүтээгдэхүүний код, Нэр, Үнэ, Хуучин үнэ, Үлдэгдэл, Ангилал, Брэнд, Тайлбар, Хэмжээ, Өнгө, Зураг,
Холбоос, Төлөв`, plus `Сонголт: Материал`. Limits: 2,000 rows and 5 MB per file. Pictures are absolute
`https://shop-test.example.mn/media/products/…` addresses.

### 2.2 Product feeds (Эх сурвалж → Бүтээгдэхүүний файл)

| URL | Format | What it tests |
| --- | --- | --- |
| `/feeds/products.json` | JSON `{ "products": [ … ] }` | Full catalog with variants |
| `/feeds/merchant.xml` | RSS 2.0 with `g:` fields (Google Merchant / Facebook catalog) | XML path; sale price → old price |
| `/feeds/products.atom` | Atom with `g:` fields | Atom path |
| `/feeds/products.csv` | Voicollo template columns | CSV path |
| `/feeds/products.xlsx` | Voicollo template columns | Excel path |
| `/feeds/stock.json` | `[{ "sku", "stock" }]` only | Partial updates |
| `/feeds/private/products.json` | JSON, needs header `X-Feed-Token: <FEED_TOKEN>` | The source's login headers |
| `/feeds/broken/html` | An HTML error page | Refused: "an HTML page, not a feed" |
| `/feeds/broken/empty` | `{ "products": [] }` | Nothing hidden from an empty answer |
| `/feeds/broken/half` | Half of the catalog | Nothing hidden when more than half would go |
| `/feeds/broken/slow` | Answers after 60 s | Time-out shown as a failed read |

**JSON item** (the keys Voicollo reads: `sku`/`id`/`code`, `name`/`title`, `description`, `brand`, `category`,
`url`/`link`, `status`, `price_mnt`/`price`, `compare_at_price_mnt`/`compare_at_price`/`old_price`,
`stock`/`quantity`/`inventory`, `images`, `variants[{ sku, price_mnt, stock, options }]`):

```json
{
  "sku": "TAL-W-SW-003",
  "name": "Говийн ноолууран цамц",
  "brand": "ТАЛ",
  "category": "Эмэгтэй > Цамц",
  "description": "100% монгол ноолуур, 12 гейж, дунд зузаан. Гараар угаана.",
  "url": "https://shop-test.example.mn/product/goviin-noolooran-tsamts",
  "status": "active",
  "price_mnt": 389000,
  "compare_at_price_mnt": 459000,
  "images": [
    "https://shop-test.example.mn/media/products/TAL-W-SW-003-1.jpg",
    "https://shop-test.example.mn/media/products/TAL-W-SW-003-2.jpg"
  ],
  "variants": [
    { "sku": "TAL-W-SW-003-CAM-M", "stock": 2, "options": { "size": "M", "color": "Тэмээн" } },
    { "sku": "TAL-W-SW-003-CAM-L", "stock": 0, "options": { "size": "L", "color": "Тэмээн" } }
  ]
}
```

**Merchant XML item**:

```xml
<item>
  <g:id>TAL-W-SW-003</g:id>
  <g:title>Говийн ноолууран цамц</g:title>
  <g:description>100% монгол ноолуур, 12 гейж.</g:description>
  <g:link>https://shop-test.example.mn/product/goviin-noolooran-tsamts</g:link>
  <g:image_link>https://shop-test.example.mn/media/products/TAL-W-SW-003-1.jpg</g:image_link>
  <g:additional_image_link>https://shop-test.example.mn/media/products/TAL-W-SW-003-2.jpg</g:additional_image_link>
  <g:price>459000.00 MNT</g:price>
  <g:sale_price>389000.00 MNT</g:sale_price>
  <g:availability>in_stock</g:availability>
  <g:quantity>14</g:quantity>
  <g:brand>ТАЛ</g:brand>
  <g:product_type>Эмэгтэй > Цамц</g:product_type>
</item>
```

Voicollo's rules the feeds respect: amounts are whole tugrik; a sale price below the price becomes the price with
the regular price as the old price; `out_of_stock` means stock 0; a product the feed stops listing is hidden (not
deleted) — except after an empty answer or one that would hide more than half; feeds up to 20 MB and 20,000
products.

### 2.3 WooCommerce-compatible API (Эх сурвалж → WooCommerce)

The site answers the part of the WooCommerce REST API that Voicollo's connector uses, at the site root:

| | |
| --- | --- |
| Shop address in Voicollo | `https://shop-test.example.mn` (https required, no path) |
| Auth | HTTP Basic, consumer key `ck_test_…` and secret `cs_test_…` (read-only; set in `/lab`) |
| `GET /wp-json/wc/v3/products?per_page=100&page=N&orderby=id&order=asc[&modified_after=ISO-8601]` | Products, with `X-WP-Total` and `X-WP-TotalPages` |
| `GET /wp-json/wc/v3/products/{id}/variations?per_page=100&page=N` | Variations of a variable product |

Product fields served: `id`, `name`, `sku`, `type` (`simple`/`variable`), `status` (`publish`, `draft`, `pending`,
`private`), `permalink`, `description`, `short_description`, `price`, `regular_price`, `sale_price`,
`manage_stock`, `stock_quantity`, `stock_status`, `categories[{ name }]`, `images[{ src }]`, `date_modified_gmt`.
Variation fields: `id`, `sku`, `price`, `regular_price`, `manage_stock`, `stock_quantity`, `stock_status`,
`attributes[{ name, option }]` with names `Хэмжээ` and `Өнгө`.

**Outgoing webhooks.** Saving a product in `/admin` (price, stock, status, delete) sends a WooCommerce-style webhook
to the address Voicollo shows on the source card (`…/woocommerce/{source_id}`):

| Header | Value |
| --- | --- |
| `X-WC-Webhook-Topic` | `product.created` · `product.updated` · `product.deleted` |
| `X-WC-Webhook-Signature` | base64 of HMAC-SHA256 of the raw body, keyed with the source's **Webhook-ийн түлхүүр** |
| `X-WC-Webhook-Source` | `https://shop-test.example.mn/` |
| `Content-Type` | `application/json` |

The body is the product as the API returns it. `/lab` can also send a webhook signed with a **wrong secret**, which
Voicollo must refuse.

### 2.4 Voicollo's public API (push)

`/admin/sync` pushes the catalog with an API key that has only `catalog:write`:

```http
POST https://api.voicollo.example/public-api/v1/products/bulk
Authorization: Bearer cb_live_…
Idempotency-Key: tal-sync-2026-12-05T10:00:00Z-p1
Content-Type: application/json

{ "items": [ { "sku": "TAL-W-SW-003", "name": "…", "price_mnt": 389000, "variants": [ … ] }, … ] }
```

Up to 500 items a call; only the fields sent change; per-row results (`name_required`, `price_invalid`,
`variant_sku_taken`, `limit_reached`, …) are shown in `/admin/sync`. A "stock only" push sends `sku` + `stock`.

### 2.5 Google Sheets

`/admin/export` also offers a CSV for a public Google Sheet: import it into Sheets, share as "anyone with the link
can view", add the sheet as a source. (A private sheet is not supported by Voicollo — a scenario checks the message.)

## 3. Ordering in chat

Orders taken by Voicollo's bot are Voicollo's own: the bot fills a cart, sends **its** checkout link, holds stock 15
minutes and numbers orders `CB-10001`… The site's own checkout numbers orders `TAL-10001`… — two different systems,
on purpose.

- **Voicollo setup:** selling mode **Захиалга авна**, delivery areas and rules from §11, payments bank transfer
  (mock account) and cash on delivery, large-order threshold 1,500,000₮ (handoff reason *high_order_value*).
- **Mirror:** Voicollo's `order.created`, `order.paid` and `order.status_changed` webhooks fill
  `/admin/voicollo-orders`.
- **Status from the shop:** buttons there call `PATCH /public-api/v1/orders/{id}` (key with `orders:write`); the
  customer is told in the widget chat.

## 4. HTTP tools — the site's tools API

Base `https://shop-test.example.mn/api/tools/v1`, header `Authorization: Bearer <TOOLS_TOKEN>` (read-only token,
rotated from `/lab`). Answers are small JSON objects (< 4 KB) in Mongolian, within Voicollo's limits: 5 s,
32 KB, no redirects, `https://` only.

| Tool name (in Voicollo) | Method & address | Parameters | «Бот үүнийг хэзээ ашиглах вэ?» |
| --- | --- | --- | --- |
| `get_site_order_status` | `GET …/orders/{order_number}` | `order_number` (text, required) | Вэб сайтаар өгсөн захиалгын (TAL-…) төлөв, хүргэлтийн мэдээллийг захиалгын дугаараар шалгана. |
| `get_store_stock` | `GET …/stock/{sku}` | `sku` (text, required) | Тодорхой барааны (кодоор) дэлгүүр тус бүрийн үлдэгдлийг шалгана. |
| `get_delivery_quote` | `GET …/delivery-quote` | `area` (text, required), `total_mnt` (integer) | Хаяг/дүүрэгт хүргэх төлбөр, хугацааг тооцоолно. |
| `get_size_advice` | `GET …/size-advice` | `height_cm`, `weight_kg` (integers, required), `fit` (text) | Өндөр, жингээр тохирох хэмжээг зөвлөнө. |
| `get_stores` | `GET …/stores` | — | Дэлгүүрүүдийн хаяг, цагийн хуваарь, утсыг өгнө. |
| `check_promo_code` | `POST …/promo/validate` | `code` (text, required), `total_mnt` (integer) | Хөнгөлөлтийн кодыг шалгаж, хөнгөлөлтийн дүнг хэлнэ. |
| `request_callback` | `POST …/callback-requests` | `name`, `phone` (text, required), `topic` (text) | Харилцагч утсаар холбогдохыг хүсвэл хүсэлт үүсгэнэ. |
| `get_loyalty_points` | `GET …/loyalty/{phone}` | `phone` (text, required) | Гишүүнчлэлийн онооны үлдэгдлийг утасны дугаараар шалгана. |

Example — `GET /api/tools/v1/orders/TAL-10023`:

```json
{
  "order_number": "TAL-10023",
  "status": "Илгээсэн",
  "placed_at": "2026-11-28 14:12",
  "items": [{ "name": "Говийн ноолууран цамц", "variant": "Тэмээн · M", "qty": 1 }],
  "delivery": { "area": "Баянзүрх", "eta": "2026-12-06", "courier_phone": "9900 0090" },
  "total_mnt": 389000
}
```

**Failure switches** (each a scenario): `TAL-0000` → 404 `{ "error": "Захиалга олдсонгүй" }`; `TAL-SLOW` → answers
after 6 s (time-out); `TAL-HUGE` → a 40 KB answer (cut at 32 KB); `TAL-ERROR` → 500; `TAL-MOVED` → 302 (not
followed); a wrong token → 401. Every call is logged in `/lab/tool-calls` with parameters, status and duration.

> Privacy note: `get_site_order_status` answers only with what a parcel slip shows, and the playbook checks the bot
> never repeats an address. Voicollo's own order look-up already restricts a customer to their own orders.

## 5. Webhooks from Voicollo

`POST https://shop-test.example.mn/api/voicollo/webhook` — registered in Voicollo (Тохиргоо → Вебхук) with all
events: `conversation.created`, `conversation.handoff`, `conversation.resolved`, `message.received`,
`message.sent`, `order.created`, `order.paid`, `order.status_changed`, `booking.created`, `csat.submitted`,
`customer.updated`.

**Envelope:** `{ "id", "type", "created_at", "tenant_id", "data" }` — `data` is the same document the public API
returns for that object.

**Verification** (`lib/voicollo/webhooks.ts`):

```ts
// X-Voicollo-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">
const { t, v1 } = parse(header);
const expected = createHmac("sha256", WEBHOOK_SECRET).update(`${t}.`).update(rawBody).digest("hex");
const fresh = Math.abs(Date.now() / 1000 - Number(t)) <= 300;
const ok = fresh && timingSafeEqual(Buffer.from(expected), Buffer.from(v1));
```

- Answer `200` within 2 s; store first, process after. Repeats (same `id`) are acknowledged and ignored.
- Bad or stale signature → `401`, logged in `/lab/webhooks` with the reason.
- **Failure injection** in `/lab`: answer `500`, or sleep 12 s (Voicollo's time-out is 10 s), to watch retries
  (1 min, 5 min, 15 min, 1 h, …) and the switch-off after 10 failures over a day.

| Event | What the site does |
| --- | --- |
| `order.created`, `order.paid`, `order.status_changed` | Upsert into `/admin/voicollo-orders` |
| `booking.created` | Add to `/admin/bookings` |
| `conversation.handoff` | A banner in `/lab`: "Voicollo asks for a person" with a link |
| `csat.submitted` | Listed with the rating in `/lab` |
| `customer.updated` | Linked to a site account by e-mail or phone, shown on the account in `/admin` |
| `conversation.*`, `message.*` | Listed in the event stream |

## 6. Knowledge base

### 6.1 Website crawl (Мэдлэгийн сан → Вэб сайт → Бүх сайт)

`/robots.txt`:

```
User-agent: VoicolloBot
Allow: /
Disallow: /cart
Disallow: /checkout
Disallow: /account
Disallow: /lab
Disallow: /admin
Disallow: /api/
Crawl-delay: 1
Sitemap: https://shop-test.example.mn/sitemap.xml

User-agent: *
Disallow: /
```

- Search engines are kept out; Voicollo's crawler (`VoicolloBot/1.0`) is let in. Pages search engines must not
  index carry `<meta name="googlebot" content="noindex">` — **not** `name="robots"`, which Voicollo also obeys.
- The sitemap lists the help centre, journal, stores, services, about, contact, legal, collections and product
  pages, in Mongolian and (`?lang=en`) English.
- Content pages are fully server-rendered (Voicollo does not run JavaScript).
- `/lab` scenarios: **edit the return policy** (Voicollo must re-read only that page), **retire a help page**
  (answers `410`; Voicollo must drop it after a complete read).

### 6.2 Documents and pictures

| Asset | Path | Use in Voicollo |
| --- | --- | --- |
| Price list | `/media/docs/tal-une-2026.pdf` | Documents |
| Care guide | `/media/docs/tal-archilgaa.docx` | Documents |
| FAQ | `/media/docs/tal-faq.md` | Documents |
| Women's size chart | `/media/knowledge/size-chart-women.png` | Pictures, tags `хэмжээ`, `size-chart`, `эмэгтэй` |
| Men's size chart | `/media/knowledge/size-chart-men.png` | Pictures, tags `хэмжээ`, `size-chart`, `эрэгтэй` |
| Care symbols | `/media/knowledge/care-symbols.png` | Pictures, tags `арчилгаа`, `угаах` |
| Store map | `/media/knowledge/store-map.png` | Pictures, tags `хаяг`, `газрын зураг`, `дэлгүүр` |

FAQ answers can also be pushed with `PUT /public-api/v1/faq` (key with `knowledge:write`) from `/admin/sync`.

## 7. Bookings

Bookings live in Voicollo; the site shows the same services and sends people to the chat. Setup in §11.4. The
`booking.created` webhook fills `/admin/bookings`, so a tester sees a chat booking arrive on the shop's side.

## 8. SMS gateway (Тохиргоо → Интеграц → SMS gateway)

Address: `https://shop-test.example.mn/api/mock-sms?to={to}&text={text}` (GET), header `X-SMS-Key: <SMS_KEY>`.
Texts land in `/lab/outbox` with the number, text and the order they belong to. Untick "only customers the
messenger cannot reach" to see every status text.

## 9. Customers, broadcasts and campaign links

- **Customers API:** a `/lab` toggle makes signup call `POST /public-api/v1/customers` (`customers:write`), so a
  site account exists in Voicollo before the person ever chats; identity then lands on the same customer.
- **Broadcasts:** identified widget visitors who ticked marketing consent at signup are the audience for a test
  broadcast on the web widget channel.
- **Product links from chat:** the «Үзэх» button adds `utm_source=chatbridge&utm_medium=<channel>`;
  `/lab/analytics` counts these visits, so a tester sees chat → site traffic.

## 10. Configuration

Environment variables (with `/lab` overrides saved in the database, secrets shown only once):

| Variable | Example | Used for |
| --- | --- | --- |
| `SITE_URL` | `https://shop-test.example.mn` | Absolute links, feeds, OG tags |
| `VOICOLLO_API_URL` | `https://api.voicollo.example` | Widget script, public API |
| `VOICOLLO_WIDGET_KEY` | `pk_live_…` | `data-key` |
| `VOICOLLO_IDENTITY_SECRET` | — | Signing identity tokens |
| `VOICOLLO_API_KEY` | `cb_live_…` | Public API (catalog push, order status, customers, FAQ) |
| `VOICOLLO_WEBHOOK_SECRET` | — | Verifying webhooks |
| `WOO_CONSUMER_KEY`, `WOO_CONSUMER_SECRET` | `ck_test_…`, `cs_test_…` | The WooCommerce mock's Basic auth |
| `WOO_WEBHOOK_URL`, `WOO_WEBHOOK_SECRET` | from Voicollo's source card | Outgoing product webhooks |
| `TOOLS_TOKEN` | — | Bearer token Voicollo's tools send |
| `FEED_TOKEN` | — | Private feed header |
| `SMS_KEY` | — | Mock SMS gateway header |
| `LAB_PASSCODE` | — | `/lab` and `/admin` access |
| `SESSION_SECRET` | — | Site session cookies |
| `DATABASE_URL` | `file:/data/tal.db` | SQLite / libSQL |

## 11. Setup checklist in Voicollo

Do these in a **dedicated test workspace**; every value comes from the site, so nothing is typed from memory.

### 11.1 Channel

1. Суваг → Web widget → **Үүсгэх**; allowed origins = `SITE_URL`; theme as §1.1.
2. Copy the public key into `/lab/voicollo`; reveal the identity secret and paste it there.
3. Add the proactive rules R1–R8 (§1.5).

### 11.2 Catalog

1. Бүтээгдэхүүн → import `tal-catalog.xlsx` (or add the JSON feed, or the WooCommerce source — one path per run).
2. Ботын дүрэм: show sold-out products on; exclude category `Туршилт`.

### 11.3 Orders and delivery

Selling mode **Захиалга авна**; payments: bank transfer (Тест банк, `5000 123 456`, ТАЛ ХХК, 24 h) and cash on
delivery; delivery rules: Mon–Sat, order by 14:00 for same-day in UB; delivery areas:

| Area | Type | Fee | Free from | Note | Also known as |
| --- | --- | --- | --- | --- | --- |
| Сүхбаатар | district | 5,000₮ | 150,000₮ | Өдөртөө (14:00 хүртэл) | 1-р хороолол, Төв талбай |
| Чингэлтэй | district | 5,000₮ | 150,000₮ | Өдөртөө | Дэнжийн мянга |
| Баянзүрх | district | 5,000₮ | 150,000₮ | Маргааш | 13-р хороолол, Улиастай, Амгалан |
| Хан-Уул | district | 5,000₮ | 150,000₮ | Маргааш | Яармаг, Зайсан |
| Баянгол | district | 5,000₮ | 150,000₮ | Маргааш | 10-р хороолол, 3-4 хороолол |
| Сонгинохайрхан | district | 7,000₮ | 150,000₮ | Маргааш | Толгойт, 21-р хороолол |
| Налайх | district | 12,000₮ | 300,000₮ | 2 хоног | — |
| Дархан-Уул | aimag | 15,000₮ | 300,000₮ | 2–3 хоног, автобусаар | Дархан |
| Орхон | aimag | 15,000₮ | 300,000₮ | 2–3 хоног | Эрдэнэт |
| Өмнөговь | aimag | 20,000₮ | — | 3–5 хоног | Даланзадгад |
| ТАЛ Төв дэлгүүр | pickup | 0₮ | — | Энхтайваны өргөн чөлөө 15 | Төв дэлгүүр |
| ТАЛ Зайсан | pickup | 0₮ | — | Зайсан, Их Монгол гудамж 7 | — |

(The site's checkout and `get_delivery_quote` use the same table — `data/delivery-areas.json`.)

### 11.4 Bookings

| Service | Minutes | Price | Pause after | Given by |
| --- | --- | --- | --- | --- |
| Хувийн стайлинг | 45 | 0₮ | 15 | Сараа, Тэмүүлэн |
| Хэмжээгээр оёх (хэмжээ авах) | 60 | 50,000₮ | 15 | Оюунаа |
| Ноолуурын арчилгаа, засвар | 30 | 20,000₮ | 10 | Болормаа, Оюунаа |
| Монограмм хатгамал | 20 | 15,000₮ | 5 | Болормаа |

| Staff | Mon–Fri | Sat | Sun |
| --- | --- | --- | --- |
| Сараа | 10:00–13:00, 14:00–19:00 | 11:00–17:00 | off |
| Тэмүүлэн | 12:00–20:00 | 11:00–17:00 | off |
| Оюунаа | 10:00–18:00 | off | off |
| Болормаа | 10:00–14:00, 15:00–19:00 | 10:00–15:00 | off |

Days off: the shop is closed on Цагаан сар (three days) and 2026-12-29 (inventory); Оюунаа is off 2026-12-15.
Rules: 15-minute steps, 2 hours' notice, 30 days ahead, both reminders on.

### 11.5 Knowledge, tools, webhooks, integrations

1. Мэдлэгийн сан → Вэб сайт → `SITE_URL`, **Бүх сайт**, daily; upload the documents and pictures in §6.2.
2. Хэрэгсэл → add the eight tools from §4 with `TOOLS_TOKEN` as `Bearer …`.
3. Тохиргоо → Вебхук → `https://shop-test.example.mn/api/voicollo/webhook`, all events; paste the signing secret
   into `/lab`.
4. Тохиргоо → API → keys: `catalog:write` + `knowledge:write` (sync), `orders:write` (order status),
   `customers:write` (signup toggle).
5. Интеграц → SMS gateway → §8.
6. Ажлын цаг (the chat team's hours, not the stores') → Mon–Sat 10:00–19:00, so the start screen can say
   «Ажлын цаг бус» on Sundays and evenings.
