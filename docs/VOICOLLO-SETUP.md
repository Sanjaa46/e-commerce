# Voicollo setup sheets — ТАЛ

Generated from the fixtures by `pnpm setup-sheet` (`lib/voicollo/setup-sheet.ts`); do not edit by hand.
`/lab/setup` shows the same sheets with the running server's address in place of `https://shop-test.example.mn`.
Follow docs/03 §11 in a **dedicated test workspace**, top to bottom; every value below is copied, never typed
from memory. Secrets go into the site's `/lab` pages, never into chat or this file.

Site: `https://shop-test.example.mn`

## 1. Channel — web widget

Суваг → Web widget → **Үүсгэх**, then Тохиргоо:

| Setting | Value |
| --- | --- |
| Allowed origins | `https://shop-test.example.mn` |
| Accent colour | `#B8875A` |
| Header colour | `#1B1A24` |
| Theme | auto |
| Font | Manrope |
| Corners | square |
| Launcher label | «Асуух» |
| Logo | `https://shop-test.example.mn/media/brand/tal-mark.png` |
| Quick questions | «Хүргэлт хэд хоног вэ?» · «Хэмжээгээ яаж сонгох вэ?» · «Буцаалт хэрхэн хийх вэ?» · «Дэлгүүр хэдэн цагт хаадаг вэ?» |

Then, in the site:

1. Copy the widget's public key (`pk_…`) into `https://shop-test.example.mn/lab/voicollo` → widget key. The API address there is
   Voicollo's `PUBLIC_API_URL`, with or without `/public-api/v1`. The widget script comes from
   `https://api.voicollo.com/widget.js` unless the widget address there says otherwise.
2. Танигдсан харилцагчийн түлхүүр → **Харуулах**; paste it into `https://shop-test.example.mn/lab/voicollo` → identity secret.

### Proactive messages (Идэвхтэй мессеж)

Up to 10 rules, checked in order. Add these eight:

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

## 2. Catalog

One path per run (each has its own playbook scenario):

- **Excel:** download `tal-catalog.xlsx` from `https://shop-test.example.mn/admin/export` → Бүтээгдэхүүн → Excel → Excel-ээс оруулах.
- **JSON feed:** Эх сурвалж → Бүтээгдэхүүний файл → `https://shop-test.example.mn/feeds/products.json` (the other feeds are listed in
  `https://shop-test.example.mn/lab/feeds`).
- **WooCommerce:** Эх сурвалж → WooCommerce → shop address `https://shop-test.example.mn`, the read-only keys made in
  `https://shop-test.example.mn/lab/woo`; paste the source card's webhook address and secret back into `/lab/woo`.

Ботын дүрэм: show sold-out products **on**; exclude the category **Туршилт**.

## 3. Orders and delivery

| Setting | Value |
| --- | --- |
| Selling mode | **Захиалга авна** |
| Bank transfer | Тест банк, account `5000 123 456`, ТАЛ ХХК, pay within 24 h |
| Cash on delivery | on |
| Large-order threshold | 1,500,000₮ (handoff reason *high_order_value*) |
| Delivery days | Mon–Sat |
| Same-day cut-off | 14:00 (central districts) |

Delivery areas (the site's checkout and `get_delivery_quote` use the same table, `data/delivery-areas.json`):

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

## 4. Bookings

Services:

| Service | Minutes | Price | Pause after | Given by |
| --- | --- | --- | --- | --- |
| Хувийн стайлинг | 45 | 0₮ | 15 | Сараа, Тэмүүлэн |
| Хэмжээгээр оёх (хэмжээ авах) | 60 | 50,000₮ | 15 | Оюунаа |
| Ноолуурын арчилгаа, засвар | 30 | 20,000₮ | 10 | Болормаа, Оюунаа |
| Монограмм хатгамал | 20 | 15,000₮ | 5 | Болормаа |

Staff hours:

| Staff | Mon–Fri | Sat | Sun |
| --- | --- | --- | --- |
| Сараа | 10:00–13:00, 14:00–19:00 | 11:00–17:00 | off |
| Тэмүүлэн | 12:00–20:00 | 11:00–17:00 | off |
| Оюунаа | 10:00–18:00 | off | off |
| Болормаа | 10:00–14:00, 15:00–19:00 | 10:00–15:00 | off |

Days off — the shop is closed: 2026-02-18 (Цагаан сар), 2026-02-19 (Цагаан сар), 2026-02-20 (Цагаан сар), 2026-12-29 (Тооллого), 2027-02-07 (Цагаан сар), 2027-02-08 (Цагаан сар), 2027-02-09 (Цагаан сар). Staff: Оюунаа — 2026-12-15.

Rules: 15-minute steps, 2 hours' notice, 30 days ahead, both reminders on.

## 5. Knowledge

1. Мэдлэгийн сан → Вэб сайт → `https://shop-test.example.mn`, **Бүх сайт**, daily.
2. Documents — download each and upload it:

| File | Address |
| --- | --- |
| Price list | `https://shop-test.example.mn/media/docs/tal-une-2026.pdf` |
| Care guide | `https://shop-test.example.mn/media/docs/tal-archilgaa.docx` |
| FAQ | `https://shop-test.example.mn/media/docs/tal-faq.md` |

3. Pictures — upload each with its tags:

| Picture | Address | Tags |
| --- | --- | --- |
| Women's size chart | `https://shop-test.example.mn/media/knowledge/size-chart-women.png` | хэмжээ, size-chart, эмэгтэй |
| Men's size chart | `https://shop-test.example.mn/media/knowledge/size-chart-men.png` | хэмжээ, size-chart, эрэгтэй |
| Care symbols | `https://shop-test.example.mn/media/knowledge/care-symbols.png` | арчилгаа, угаах |
| Store map | `https://shop-test.example.mn/media/knowledge/store-map.png` | хаяг, газрын зураг, дэлгүүр |

4. The FAQ can also be pushed from `https://shop-test.example.mn/admin/sync` (an API key with `knowledge:write`, section 8): 80 answers,
   the 40 in Mongolian and the same 40 in English, approved, so the bot uses them at once.

## 6. Tools

Хэрэгсэл → add each tool. Base address `https://shop-test.example.mn/api/tools/v1`; header `Authorization: Bearer <TOOLS_TOKEN>` with
the token made (and shown once) in `https://shop-test.example.mn/lab/tool-calls`.

| Tool name | Method & address | Parameters | «Бот үүнийг хэзээ ашиглах вэ?» |
| --- | --- | --- | --- |
| `get_site_order_status` | `GET https://shop-test.example.mn/api/tools/v1/orders/{order_number}` | order_number (text, заавал) | Вэб сайтаар өгсөн захиалгын (TAL-…) төлөв, хүргэлтийн мэдээллийг захиалгын дугаараар шалгана. |
| `get_store_stock` | `GET https://shop-test.example.mn/api/tools/v1/stock/{sku}` | sku (text, заавал) | Тодорхой барааны (кодоор) дэлгүүр тус бүрийн үлдэгдлийг шалгана. |
| `get_delivery_quote` | `GET https://shop-test.example.mn/api/tools/v1/delivery-quote` | area (text, заавал), total_mnt (integer) | Хаяг/дүүрэгт хүргэх төлбөр, хугацааг тооцоолно. |
| `get_size_advice` | `GET https://shop-test.example.mn/api/tools/v1/size-advice` | height_cm, weight_kg (integer, заавал), fit (text) | Өндөр, жингээр тохирох хэмжээг зөвлөнө. |
| `get_stores` | `GET https://shop-test.example.mn/api/tools/v1/stores` | — | Дэлгүүрүүдийн хаяг, цагийн хуваарь, утсыг өгнө. |
| `check_promo_code` | `POST https://shop-test.example.mn/api/tools/v1/promo/validate` | code (text, заавал), total_mnt (integer) | Хөнгөлөлтийн кодыг шалгаж, хөнгөлөлтийн дүнг хэлнэ. |
| `request_callback` | `POST https://shop-test.example.mn/api/tools/v1/callback-requests` | name, phone (text, заавал), topic (text) | Харилцагч утсаар холбогдохыг хүсвэл хүсэлт үүсгэнэ. |
| `get_loyalty_points` | `GET https://shop-test.example.mn/api/tools/v1/loyalty/{phone}` | phone (text, заавал) | Гишүүнчлэлийн онооны үлдэгдлийг утасны дугаараар шалгана. |

## 7. Webhooks

Тохиргоо → Вебхук → `https://shop-test.example.mn/api/voicollo/webhook`, **all events**. Paste the signing secret into
`https://shop-test.example.mn/lab/webhooks`.

## 8. API keys

Тохиргоо → API → create the keys and paste them into `https://shop-test.example.mn/lab/voicollo`:

| Scopes | Used for |
| --- | --- |
| `catalog:write` + `knowledge:write` | catalog push and FAQ push from `/admin/sync` |
| `orders:write` | chat-order status from `/admin/voicollo-orders` |
| `customers:write` | the signup switch in `/lab/voicollo` |

## 9. SMS gateway

Интеграц → SMS gateway: address `https://shop-test.example.mn/api/mock-sms?to={to}&text={text}` (GET), header `X-SMS-Key` with the key made
in `https://shop-test.example.mn/lab/outbox`. Untick "only customers the messenger cannot reach" to see every status text.

## 10. Chat team hours

Ажлын цаг (the chat team's hours, not the stores'): **Mon–Sat 10:00–19:00**, so the start screen says «Ажлын цаг бус»
on Sundays and evenings.

## Check

`https://shop-test.example.mn/lab/voicollo` → the pre-flight check: widget, origin, identity secret, API key and webhook secret all green.
Then start the playbook (docs/05) from `https://shop-test.example.mn/lab/scenarios`.
