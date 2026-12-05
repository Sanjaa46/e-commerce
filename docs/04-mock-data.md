# 04 · Mock data

All data is fictional, deterministic and resettable. It lives as fixtures in `data/` (JSON, validated by zod),
is seeded into SQLite at start-up, and `/lab/reset` restores it in one click. The same fixtures generate the
feeds, the WooCommerce API, the Excel exports and the Voicollo setup sheets, so the site and Voicollo can never
disagree about a price.

## 1. Rules

- **No real people or places of business.** Names are common Mongolian given names; phones come from the reserved
  range `9900 0001`–`9900 0099`; e-mails end in `@example.mn`; addresses are plausible but not real doors.
- **Bilingual.** Every customer-facing text field has `mn` and `en` (`name.mn`, `name.en`, …); Mongolian is written
  first.
- **Money** is an integer in tugrik (`price_mnt: 389000`), displayed `389,000₮`.
- **Codes:** product `TAL-<group>-<type>-<nnn>` (e.g. `TAL-W-SW-003`), variant `<product>-<COLOR>-<SIZE>`
  (`TAL-W-SW-003-CAM-M`), site order `TAL-10001`…, customer `cust_<ulid>`.
- **Time:** stored in UTC, shown in Ulaanbaatar time (UTC+8); relative fixtures ("3 days ago") are resolved at seed
  time so order histories always look recent.

## 2. Data model

```mermaid
erDiagram
  CATEGORY ||--o{ PRODUCT : contains
  PRODUCT ||--|{ VARIANT : has
  PRODUCT ||--o{ PRODUCT_IMAGE : shows
  PRODUCT ||--o{ REVIEW : receives
  CUSTOMER ||--o{ ADDRESS : keeps
  CUSTOMER ||--o{ ORDER : places
  CUSTOMER ||--o{ WISHLIST_ITEM : saves
  CART ||--o{ CART_LINE : holds
  ORDER ||--|{ ORDER_LINE : contains
  ORDER ||--o{ PAYMENT : paid_by
  ORDER ||--o{ ORDER_EVENT : history
  VARIANT ||--o{ STORE_STOCK : stocked_in
  STORE ||--o{ STORE_STOCK : holds
  SERVICE }o--o{ STAFF : given_by
  DELIVERY_AREA ||--o{ ORDER : delivers
  PROMO_CODE ||--o{ ORDER : discounts
```

Test-only tables: `voicollo_event` (webhooks received), `outbound_call` (webhooks and API calls sent), `tool_call`
(tool requests received), `mail_outbox`, `sms_outbox`, `visit` (utm analytics), `voicollo_order` and
`voicollo_booking` (mirrors), `lab_setting`.

| Entity | Key fields |
| --- | --- |
| `category` | `slug`, `name{mn,en}`, `parent`, `path` (`Эмэгтэй > Цамц`), `sort` |
| `product` | `sku`, `slug`, `name{mn,en}`, `description{mn,en}`, `brand`, `category`, `material`, `origin`, `care{mn,en}`, `specs[{name,value}]`, `price_mnt`, `compare_at_price_mnt?`, `status` (`active`/`hidden`/`draft`), `featured` (0–100), `tags[]`, `created_at` |
| `variant` | `sku`, `product`, `options{size?,color?}`, `color_hex?`, `price_mnt?` (null = product price), `stock?` (null = not counted) |
| `product_image` | `product`, `url` (absolute, public), `alt{mn,en}`, `sort` |
| `store_stock` | `variant`, `store`, `qty` |
| `customer` | `id`, `name`, `phone`, `email`, `password_hash`, `marketing_consent`, `loyalty_points`, `created_at` |
| `address` | `customer`, `area`, `khoroo`, `building`, `door`, `note`, `is_default` |
| `order` | `number`, `customer?`, `contact{name,phone,email}`, `status`, `delivery{type,area,address?,fee}`, `payment_method`, `promo?`, `subtotal`, `discount`, `total`, `tracking?`, `placed_at` |
| `order_line` | `order`, `variant`, `name`, `options`, `qty`, `unit_price` |
| `payment` | `order`, `method` (`qpay`/`card`/`transfer`/`cod`), `status` (`pending`/`paid`/`failed`/`refunded`), `reference`, `card_last4?` |
| `store` | `slug`, `name{mn,en}`, `address{mn,en}`, `phone`, `hours[]`, `closed_dates[]`, `is_pickup` |
| `service` | `slug`, `name{mn,en}`, `minutes`, `price_mnt`, `pause_minutes`, `staff[]`, `description{mn,en}` |
| `delivery_area` | `name`, `type` (`district`/`aimag`/`soum`/`pickup`), `fee_mnt`, `free_from_mnt?`, `note`, `aliases[]` |
| `promo_code` | `code`, `kind` (`percent`/`amount`/`free_delivery`), `value`, `min_total_mnt?`, `valid_from`, `valid_to`, `max_uses?`, `used` |

## 3. Catalog — 70 products

| Category path | Products | Price range | Variants |
| --- | --- | --- | --- |
| Эмэгтэй > Цамц | 10 | 189,000–459,000₮ | size XS–XL × 3–5 colours |
| Эмэгтэй > Кардиган | 6 | 229,000–429,000₮ | size × colour |
| Эмэгтэй > Пальто | 4 | 890,000–1,890,000₮ | size S–L × 2 colours |
| Эмэгтэй > Даашинз | 4 | 329,000–549,000₮ | size XS–L |
| Эрэгтэй > Цамц | 8 | 219,000–499,000₮ | size S–XXL × colour |
| Эрэгтэй > Пальто | 3 | 990,000–1,690,000₮ | size M–XXL |
| Эрэгтэй > Хантааз | 3 | 169,000–259,000₮ | size |
| Хүүхэд | 6 | 89,000–189,000₮ | ages 2–3, 4–5, 6–7, 8–9 |
| Гэр ахуй > Хөнжил | 4 | 349,000–990,000₮ | size 150×200 / 200×220 |
| Гэр ахуй > Дэр | 3 | 79,000–129,000₮ | colour |
| Гэр ахуй > Эсгий хивс | 3 | 290,000–790,000₮ | size |
| Дагалдах > Ороолт | 5 | 129,000–289,000₮ | colour, one size |
| Дагалдах > Малгай, бээлий | 4 | 59,000–99,000₮ | colour |
| Дагалдах > Оймс | 3 | 19,000–39,000₮ | size 36–38 / 39–41 / 42–44 |
| Эсгий > Шаахай | 2 | 59,000–79,000₮ | size 36–46 (11 sizes) × colour |
| Бэлгийн карт | 1 | 50,000–500,000₮ | amount (variants with their own price) |
| Туршилт > Нууц | 1 | 1,000₮ | — (in a category Voicollo is told to exclude) |

Colours carry Mongolian names and hex values: Тэмээн `#B8875A`, Цагаан `#F4F1EA`, Саарал `#9A968F`, Хар
`#1E1E22`, Цэнхэр `#2E4A6B`, Оюу `#1D6F6C`, Улаан `#9E2F2A`, Ногоон `#4F6B3A`, Ягаан `#D9A7A0`, Шар `#D9B45A`.

### Deliberate edge cases

| Case | Product | What it checks in Voicollo |
| --- | --- | --- |
| Many variants | Эсгий шаахай: 11 sizes × 3 colours = 33 variants | Order button shows one card per variant in stock |
| Variant prices differ | Бэлгийн карт 50k / 100k / 200k / 500k | Card shows «-с» (from) price |
| No variants | Ноолууран ороолт Classic (one size, stock not counted) | One-tap add to cart |
| Sold out product | Тэмээн пальто «Нүүдэл» (all variants 0) | Shown as «Дууссан», or hidden when the rule is off |
| One variant sold out | Говийн цамц — Тэмээн L = 0 | Bot offers other sizes |
| Low stock | 6 variants with 1–3 left | «Цөөн үлдсэн» badge; stock answers |
| Old price | 11 products with `compare_at_price_mnt` | Struck price on cards; sale questions |
| Long Mongolian name | «Говь-Алтайн хонины ноосон гар хийцийн эсгий хивс, 200×300 см, үндэсний хээтэй» | Card truncation, Messenger title limits |
| Latin-only name | «Cashmere Travel Wrap» | Search across scripts |
| Near-duplicate names | «Ноолууран цамц Classic» and «Ноолууран цамц Classic+» | Bot asks which one |
| Hidden product | 3 products with `status: hidden` | Never offered, even by name |
| Draft product | 2 products with `status: draft` | Never offered |
| Picture problems | 1 product whose second image 404s; 1 whose image URL is a private address (`http://10.0.0.5/x.jpg`, in the error export only) | Import notes the failure on the product |
| Excluded category | `Туршилт > Нууц` | Bot never mentions it |
| Price boundaries | 19,000₮ socks; 1,890,000₮ coat | Formatting; large-order handoff at 1,500,000₮ |

Each product has 3–5 images, 2–6 reviews, specifications (material, gauge, weight, origin), a care text and a
delivery note.

## 4. Stores, services and staff

| Store | Address (mock) | Hours | Pickup | Note |
| --- | --- | --- | --- | --- |
| ТАЛ Төв дэлгүүр | Энхтайваны өргөн чөлөө 15, Сүхбаатар дүүрэг | Mon–Sat 10:00–20:00, Sun 11:00–18:00 | ✓ | Flagship; all services |
| ТАЛ Зайсан | Их Монгол гудамж 7, Хан-Уул дүүрэг | Mon–Sun 11:00–20:00 | ✓ | Styling only |
| ТАЛ Дархан | Дархан, 3-р баг, Худалдааны төв 2 давхар | Mon–Fri 10:00–19:00, Sat 10:00–16:00 | — | No services |

All stores close for Цагаан сар (three days) and on 2026-12-29 (stock count). Services and staff are listed in
[03 · §11.4](03-voicollo-integration.md#114-bookings); the site's `/services` pages show the same data.

## 5. Customers and accounts

Password for every persona: `Tal-test-2026` (the login page offers a persona picker in test mode).

| Persona | E-mail / phone | Profile | Tests |
| --- | --- | --- | --- |
| Батболд Ганбаатар | batbold@example.mn · 9900 0012 | Loyal, 6 orders, 2,450 points, consented to marketing | Identity, order history, loyalty tool, broadcasts |
| Сараа Дорж | saraa@example.mn · 9900 0023 | New, no orders | Welcome rule, first-order promo |
| Тэмүүлэн Бат | — · 9900 0034 | Phone only, no e-mail | Identity without e-mail; SMS integration |
| Anna Petersen | anna@example.mn · 9900 0045 | English speaker, lives in UB | English UI and English chat |
| Мөнх-Эрдэнэ Сүх | munkherdene@example.mn · 9900 0056 | Has an unpaid bank-transfer order | Pending payment questions |
| Ганаа Цэнд | ganaa@example.mn · 9900 0067 | Has a cancelled order and a return | Returns policy, cancelled status |
| Admin | admin@example.mn | Mock back-office user | `/admin` |

## 6. Site orders — 28 seeded

Spread over the last 120 days, so the tools and account pages have something to show:

| Status | Count | Notes |
| --- | --- | --- |
| Төлбөр хүлээж буй (awaiting payment) | 3 | Bank transfer, one past its deadline |
| Төлөгдсөн (paid) | 4 | QPay and card |
| Бэлтгэж буй (packing) | 3 | |
| Илгээсэн (shipped) | 5 | With courier phone and expected day; `TAL-10023` is the scenario order |
| Хүргэсэн (delivered) | 9 | |
| Цуцлагдсан (cancelled) | 2 | One by the customer, one out of stock |
| Буцаалт (returned) | 2 | With a refund |

Special numbers for tool failure scenarios: `TAL-0000`, `TAL-SLOW`, `TAL-HUGE`, `TAL-ERROR`, `TAL-MOVED`
([03 · §4](03-voicollo-integration.md#4-http-tools--the-sites-tools-api)).

## 7. Promo codes

| Code | Rule | Tests |
| --- | --- | --- |
| `WELCOME10` | 10% off a first order | Valid for Сараа, refused for Батболд |
| `TAL20` | 20% off from 200,000₮ | Minimum total |
| `FREESHIP` | Free delivery | Delivery fee becomes 0₮ |
| `GIFT50K` | 50,000₮ off from 300,000₮ | Fixed amount |
| `WINTER2025` | Expired 2026-03-01 | Expired message |
| `LIMITED` | Max uses reached | Exhausted message |

## 8. Content

| Content | Amount | Source |
| --- | --- | --- |
| FAQ | 40 questions and answers (shipping, returns, payment, sizing, care, gift cards, stores, loyalty) in mn + en | `data/faq.json`; shown on `/help`, exported for Voicollo |
| Help pages | Shipping, returns, payment, sizing, care, gift cards, loyalty | `data/pages/*.md` |
| Journal | 5 articles: how cashmere is graded, washing cashmere, a Цагаан сар gift guide, from goat to sweater, sizing without a tape | `data/articles/*.md` |
| Company | About, contact, terms, privacy | `data/pages/*.md` |

Every policy states concrete facts (14 days to return, 150,000₮ free delivery, same-day before 14:00 in central
districts, gift cards valid 1 year) — the facts the bot is tested on, and the same numbers as in Voicollo's setup.

## 9. Images and assets

- ~280 product images (70 × 4 on average), 12 editorial images, 3 store photos, 4 knowledge pictures (size charts,
  care symbols, store map), 3 documents (PDF price list, DOCX care guide, Markdown FAQ).
- Stored under `public/media/` with stable names (`TAL-W-SW-003-1.jpg`), so feed and import URLs never change.
- `public/media/CREDITS.md` lists the source and licence of every photograph.
