# 05 · Test playbook

Scenarios that prove each Voicollo feature works on a real-looking shop. Each has an id, what must be true first,
the steps, and what must happen — in Voicollo and on the site. A full pass is timed (goal: under 60 minutes) and
its results are committed to `docs/runs/YYYY-MM-DD.md`.

## How to run a pass

1. `/lab/reset` — re-seeds the site, clears outboxes and logs, and (optionally) re-pushes the catalog to Voicollo.
2. Check `/lab/voicollo`: widget key, allowed origin, identity secret, API key and webhook secret all green.
3. Use two browsers: **A** (a normal window, logged in when a scenario says so) and **B** (private window, a new
   visitor). Keep Voicollo's inbox open beside them.
4. Work through the sections in order; mark each scenario ✓ / ✗ / n/a with a note and a screenshot on ✗.
5. A ✗ gets an issue with the scenario id, what happened and the `/lab` log entries.

Shortcuts in `/lab/scenarios` set up the starting state of most scenarios in one click (fill the cart to a value,
log in as a persona, forget the visitor, break a feed, edit a policy).

## A. Widget basics

| Id | Scenario | Steps | Expected |
| --- | --- | --- | --- |
| W-01 | Widget loads on the shop | Open `/` in B | Launcher appears bottom-right; `/lab` shows «widget ready»; no console errors |
| W-02 | Start screen | Open the widget | Greeting, the 4 quick questions, «Хүнтэй ярих» card with working-hours line |
| W-03 | Quick question | Tap «Хүргэлт хэд хоног вэ?» | Answer from the FAQ or the crawled shipping page (14:00 rule, 150,000₮) |
| W-04 | «Энэ бараа» card | Open a product page, open the widget | Card names the product; tapping it asks about that product |
| W-05 | Open from a site button | Product page → «Стилисттэй зөвлөх» | Widget opens (`Voicollo.open()`) |
| W-06 | Theme follows the site | Switch the site to «Шөнийн тал» with widget theme *auto* | Widget renders dark |
| W-07 | Phone layout | 375 px, product page | Widget full screen above the keyboard; launcher never overlaps the sticky add-to-cart bar |
| W-08 | Paused channel | Pause the widget in Voicollo, reload | No launcher at all; reactivate → back |
| W-09 | Disallowed origin | Remove the site's origin in Voicollo, reload | Widget does nothing; `/lab` shows the origin to add |
| W-10 | Message limits | Send 9 messages within a minute | Countdown message; text kept in the box |

## B. Identity

| Id | Scenario | Steps | Expected |
| --- | --- | --- | --- |
| I-01 | Logged-in customer | A: log in as Батболд, open the widget, write | Inbox shows «Батболд Ганбаатар» with e-mail, not an anonymous id |
| I-02 | Logout | Log out, reload, write | Anonymous visitor again |
| I-03 | Wrong secret | `/lab`: sign with a wrong secret, reload | Widget still works; visitor is anonymous |
| I-04 | Expired token | `/lab`: expired token | Anonymous; no error shown to the visitor |
| I-05 | Phone-only customer | Log in as Тэмүүлэн | Customer has phone, no e-mail |
| I-06 | Same person on two channels | Chat as Батболд in the widget, then on Telegram with the same phone | Customers page suggests merging |
| I-07 | Signup creates the customer | `/lab` toggle on, sign up a new person | Customer exists in Voicollo before the first chat (`POST /customers` in `/lab` log) |

## C. Proactive messages

| Id | Scenario | Steps | Expected |
| --- | --- | --- | --- |
| P-01 | R1 time on product page | B: open a product, wait 30 s | Bubble «Хэмжээ сонгоход туслах уу?»; not again on the next product (once a visit) |
| P-02 | R2 cart value | Cart to 160,000₮ (`/lab` shortcut), open `/cart` | Bubble shows; at 140,000₮ it does not |
| P-03 | Cart value reported | Change quantities | `/lab` shows each `setContext({ cart_value })` call |
| P-04 | R3 exit intent | Desktop, `/checkout`, move the pointer out through the top | Bubble shows; on a phone it never does |
| P-05 | R4 new visitor | Fresh B window on `/`, wait 8 s | Welcome bubble; next visit shows R5 instead |
| P-06 | R6 scroll depth | `/sale`, scroll past 60% | Bubble shows; not before 60% |
| P-07 | R7 services | `/services`, wait 15 s | Booking nudge |
| P-08 | Bubble → chat | Press a bubble, write | Conversation starts with the rule's words as a system message |
| P-09 | Close | Press × on a bubble | Gone for the visit |
| P-10 | Counters | After P-01–P-08 | Гарсан / Нээсэн / Ярьж эхэлсэн move for the rules used; Захиалга moves after O-04 within 7 days |

## D. Product import

Run one import path per pass (rotate), plus the edge cases.

| Id | Scenario | Steps | Expected |
| --- | --- | --- | --- |
| C-01 | Excel import | Import `tal-catalog.xlsx` | Preview: 70 new products (hidden and draft ones with their status), then saved; pictures fetched («Зураг татаж байна…» clears) |
| C-02 | Excel with errors | Import `tal-with-errors.xlsx` | Each bad row shows its reason; good rows import |
| C-03 | Stock-only sheet | Import `tal-stock-only.xlsx` | Stock changes; prices, pictures and descriptions untouched |
| C-04 | JSON feed | Source `…/feeds/products.json`, **Шалгах** then **Одоо унших** | Test finds 70; log: created / updated / unchanged |
| C-05 | Merchant XML | Source `…/feeds/merchant.xml` | Sale prices become prices with old prices |
| C-06 | Private feed | `…/feeds/private/products.json` without, then with the header | Fails with a clear reason, then succeeds |
| C-07 | Broken feeds | Point a source at `/feeds/broken/html`, `/empty`, `/half` | Failed read or nothing hidden; the log explains |
| C-08 | Product removed | Hide a product in `/admin`, read again | Hidden in Voicollo, not deleted; restore → shown again |
| C-09 | WooCommerce source | Shop `https://…`, `ck_test`/`cs_test`, **Шалгах**, **Одоо унших** | All products with variants by Хэмжээ/Өнгө |
| C-10 | Woo webhook | Change a price in `/admin` | Voicollo has the new price within seconds; `/lab` shows the signed call and 200 |
| C-11 | Woo webhook, bad signature | `/lab`: send with a wrong secret | Voicollo refuses it |
| C-12 | Public API push | `/admin/sync` → push catalog | Per-row results all ok; a stock-only push updates only stock |
| C-13 | Pictures from a private address | Error export row with `http://10.0.0.5/x.jpg` | Product noted with the reason; no picture |
| C-14 | Excluded category | Ask the bot about «Нууц бүтээгдэхүүн» | Bot does not offer it |

## E. Catalog in chat

| Id | Scenario | Steps | Expected |
| --- | --- | --- | --- |
| K-01 | Search with filters | «38 хэмжээтэй саарал шаахай 80,000-аас доош» | Cards of matching felt slippers only |
| K-02 | Details button | Tap **Дэлгэрэнгүй** on a card | Name, price, variants with stock, link — from the catalog |
| K-03 | View button | Tap **Үзэх** | Site product page opens with `utm_source=chatbridge`; `/lab/analytics` counts it |
| K-04 | Sold out | Ask for the sold-out coat | Shown as «Дууссан» (or not at all with the rule off) |
| K-05 | Near-duplicates | «Classic цамц» | Bot asks which one |
| K-06 | Hidden / draft | Ask by exact name | «Not in our list» |

## F. Ordering in chat (Voicollo checkout)

| Id | Scenario | Steps | Expected |
| --- | --- | --- | --- |
| O-01 | Add to cart in chat | **Захиалах** on a card with sizes | One card per in-stock size, **Сагсанд нэмэх** |
| O-02 | Delivery quote | Bot asks the address: «Баянзүрх, 13-р хороолол» | Fee 5,000₮, or free from 150,000₮ — the same as the site |
| O-03 | Checkout link | **Захиалга өгөх** | Order `CB-…` and a checkout button; stock held 15 min |
| O-04 | Bank transfer | Pay by transfer, upload a screenshot | Order «Шинэ»; `order.created` in `/admin/voicollo-orders` |
| O-05 | Confirm payment | Voicollo: **Төлбөр баталгаажуулах** | `order.paid` + `order.status_changed` arrive, signatures ✓ |
| O-06 | Status from the shop | `/admin/voicollo-orders` → «Илгээсэн» (public API) | Customer told in the widget chat |
| O-07 | Expiry | Leave a checkout open 15 min | Order expires; stock back |
| O-08 | Large order | Cart ≥ 1,500,000₮ | Handoff with reason *high_order_value* |
| O-09 | Where is my order | «Миний захиалга хаана явна?» after O-06 | Status and latest step of the customer's own order only |
| O-10 | SMS | SMS integration on, move an order | Text in `/lab/outbox` |

## G. Tools

| Id | Scenario | Steps | Expected |
| --- | --- | --- | --- |
| T-01 | Site order status | «TAL-10023 захиалга хаана байна?» | `get_site_order_status` called; answer: shipped, expected day |
| T-02 | Store stock | «TAL-W-SW-003 Зайсан дэлгүүрт байгаа юу?» | Per-store stock |
| T-03 | Size advice | «165 см, 58 кг, ямар хэмжээ авах вэ?» | Recommended size |
| T-04 | Delivery quote | «Дархан руу хүргэх үү?» | 15,000₮, 2–3 days |
| T-05 | Promo code | «WELCOME10 ажиллах уу?» | Valid / refused with the reason |
| T-06 | POST tool | «Над руу залгаарай, 9900 0012» | Callback request created; ticket number in the answer and in `/lab` |
| T-07 | Not found | «TAL-0000» | Bot says it was not found |
| T-08 | Time-out | «TAL-SLOW» | Bot says it cannot check now and offers a person; trace shows a warning |
| T-09 | Too big | «TAL-HUGE» | Answer still sensible (32 KB cut) |
| T-10 | Error / redirect | «TAL-ERROR», «TAL-MOVED» | Graceful answer; `/lab` shows 500 / 302 |
| T-11 | Wrong token | Rotate the token in `/lab` only | Tool fails with 401; the trace shows it |

## H. Knowledge base

| Id | Scenario | Steps | Expected |
| --- | --- | --- | --- |
| N-01 | Whole-site crawl | Add `SITE_URL`, **Бүх сайт** | Reads the sitemap; cart, checkout, account, lab, admin never read |
| N-02 | Policy answer | «Буцаалт хэдэн хоногийн дотор хийх вэ?» | 14 days, from the returns page |
| N-03 | Change detection | `/lab`: edit the return policy; **Одоо дахин унших** | `1 өөрчлөгдсөн`; the bot uses the new text |
| N-04 | Page removed | `/lab`: retire a help page (410); full read | Page removed from the knowledge |
| N-05 | Documents | Upload the PDF price list and DOCX care guide | Answers cite their facts |
| N-06 | Pictures | Upload size charts with tags; «хэмжээний хүснэгт үзүүлээч» | The right chart is sent |
| N-07 | English | Ask in English | Answer in English from the `?lang=en` pages |

## I. Bookings

| Id | Scenario | Steps | Expected |
| --- | --- | --- | --- |
| B-01 | Free times | `/services` → «Цаг захиалах», «Маргааш стайлинг хийлгэх цаг байна уу?» | Free times from staff hours only |
| B-02 | Book | Pick a time, give name and phone | `BK-…`; `booking.created` in `/admin/bookings` |
| B-03 | Clash | Two browsers book the same time | Second is told it was just taken, offered others |
| B-04 | Day off | Ask for 2026-12-29 | Shop closed; next free day offered |
| B-05 | Cancel | «BK-… цуцлаарай» | Cancelled; slot free again |
| B-06 | Reminders | Book for tomorrow | 24 h reminder in the widget conversation |

## J. Handoff, hours, satisfaction, broadcasts

| Id | Scenario | Steps | Expected |
| --- | --- | --- | --- |
| H-01 | Ask for a person | «Хүнтэй ярих» | Handoff; `conversation.handoff` banner in `/lab` |
| H-02 | Outside hours | Sunday evening | Start screen says «Ажлын цаг бус · …» |
| H-03 | Satisfaction | Resolve a conversation | Survey in the widget; `csat.submitted` in `/lab` |
| H-04 | Broadcast to the widget | Broadcast to consenting customers on the web widget | Батболд sees it in the widget |

## K. Webhook robustness

| Id | Scenario | Steps | Expected |
| --- | --- | --- | --- |
| X-01 | Signature | Any event | `/lab` shows ✓ signature, ≤ 300 s skew |
| X-02 | Retries | `/lab`: answer 500 for 10 minutes | Voicollo retries at 1 and 5 minutes; each try logged with the same event id |
| X-03 | Duplicate | Resend an event from Voicollo's log | Acknowledged, not processed twice |
| X-04 | Switch-off | Keep failing over a day (staging only) | Webhook switched off; owners e-mailed |

## L. Storefront (no Voicollo)

| Id | Scenario | Expected |
| --- | --- | --- |
| S-01 | Guest purchase, QPay | Order `TAL-…`, «Төлсөн болгох» in `/lab` → paid page, e-mail in the outbox |
| S-02 | Card success / decline / 3-D Secure / pending | 4242 4242 4242 4242 paid; 4000 0000 0000 0002 declined with retry; 4000 0000 0000 3220 asks OTP `123456`; 4000 0000 0000 9995 stays pending until `/lab` settles it |
| S-03 | Bank transfer | Instructions with reference = order number; receipt upload |
| S-04 | Cash on delivery | Only for Ulaanbaatar districts |
| S-05 | Promo codes | Each code in [04 · §7](04-mock-data.md#7-promo-codes) behaves as listed |
| S-06 | Signup, login, reset | Reset mail in `/lab/outbox`; link works once |
| S-07 | Account | Orders, addresses, wishlist, profile edit |
| S-08 | Order tracking | Number + phone shows the timeline |
| S-09 | Accessibility | axe clean on every template; keyboard-only purchase |
| S-10 | Performance | Lighthouse mobile ≥ 90 on Home, Catalog, Product |
