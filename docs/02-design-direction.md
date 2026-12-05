# 02 · Design direction — ТАЛ

> Made with the frontend-design skill: commit to one bold, coherent idea and execute it with precision. ТАЛ must
> look like a shop people would trust with a 900,000₮ coat — and stay calm and fast in the parts where they pay.
> A one-page visual reference lives in [`design/style-tile.html`](../design/style-tile.html).

## 1. The brand (mock)

**ТАЛ** (*tal*, "steppe") — a Mongolian cashmere & felt house in Ulaanbaatar. Knitwear, coats, felt homeware and
accessories; in-store services by appointment (styling, made-to-measure fitting, care & repair, monogramming);
three stores (two in Ulaanbaatar, one in Darkhan) and delivery nationwide.

**Why this brand is good for testing Voicollo**

| Need | What ТАЛ gives |
| --- | --- |
| Variants the bot asks by | Size *and* colour (the two names Voicollo's bot asks by), one-size items, gift cards with no variants |
| Price range and sales | 19,000₮ socks to a 1,890,000₮ coat; old prices on about 15% of products |
| Stock pressure | Limited knitwear: plenty, 1–3 left, sold-out variants, sold-out products |
| Bookings | Services that only exist by appointment, with staff, hours and days off |
| Knowledge | Real questions about care, cashmere grades, sizing, delivery, returns |
| Tools | Order status, store stock, size advice, delivery quotes — all naturally asked |
| Campaigns | Seasonal collections and a Цагаан сар gift guide for proactive messages and broadcasts |

**Voice.** Calm, warm, precise. Mongolian first (formal «та»), English second. Product copy talks about material,
origin, feel and care, so the bot has real facts to answer from.

## 2. Concept — «Эсгий ба оёдол» (felt and stitch)

**Tone:** editorial luxury × nomadic craft — refined minimalism with tactile detail.

**Principle: drama in browsing, calm in buying.** Home, collections, journal and product storytelling carry the
editorial layouts and the motion. Cart, checkout, payment and account are quiet, conventional and fast.

**The one thing people remember — the stitch.** A hand saddle-stitch, drawn as a slightly irregular dashed SVG
path, is ТАЛ's signature:

- it sews itself under a section title as the title enters the viewport;
- it is the checkout progress line — `Мэдээлэл ─ ─ Хүргэлт ─ ─ Төлбөр ─ ─ Баталгаажуулах` — stitching itself to the
  next step;
- it outlines the active filter chip and the selected size;
- it runs along the open edge of the cart drawer;
- a link's hover underline is stitched, not ruled.

**Supporting motifs**

- **The horizon line.** The home hero sets its headline on the horizon of a steppe photograph; a 1 px rule continues
  from the horizon across the page and becomes the header's bottom border once you scroll.
- **Felt grain.** A 3–4% SVG noise overlay on the cream surfaces, so the background reads as felt, not flat beige.
- **Өлзий хээ** (the endless knot), drawn as one geometric stroke: the loading mark, empty states and the odd
  section ornament — sparingly.

## 3. Colour

Two themes: **«Өдрийн тал»** (day, the default) and **«Шөнийн тал»** (night) — following the system setting, with
a toggle. The night theme also lets us test the Voicollo widget's *auto* theme against a dark page.

| Token | Day | Night | Use |
| --- | --- | --- | --- |
| `--felt` | `#F3EDE3` | `#15141B` | page background |
| `--fleece` | `#FBF8F2` | `#1F1E27` | cards, drawers, inputs |
| `--ink` | `#1B1A24` | `#F1EBDF` | text; primary button fill (day) |
| `--stone` | `#6B655B` | `#A8A296` | secondary text, captions |
| `--line` | `#DCD3C4` | `#33313D` | hairlines, borders |
| `--camel` | `#B8875A` | `#CFA174` | brand fill: badges, selected swatches, banners — **never text on felt** |
| `--camel-deep` | `#8A5A2E` | `#E0B88C` | brand-coloured text, editorial links |
| `--oyu` (turquoise) | `#1D6F6C` | `#5DBDB7` | interaction: checkout CTA, links, focus ring |
| `--ochre` | `#D08B2C` | `#E3A24B` | highlights: «Шинэ», markers in `/lab` |
| `--madder` | `#A3372A` | `#EC8A74` | sale price, errors, «Дууссан» |
| `--moss` | `#4F6B3A` | `#9DBA7F` | success, «Бэлэн байна», stock OK |
| `--on-accent` | `#FFFFFF` | `#15141B` | text on oyu / madder / moss fills |

**Measured contrast** (WCAG 2.x, on `--felt`):

| Text token | Day | Night |
| --- | --- | --- |
| ink | 14.8 : 1 | 15.4 : 1 |
| stone | 5.0 : 1 | 7.2 : 1 |
| camel-deep | 5.0 : 1 | 9.9 : 1 |
| oyu | 5.1 : 1 | 8.2 : 1 |
| madder | 5.8 : 1 | 7.4 : 1 |
| moss | 5.2 : 1 | 8.5 : 1 |

Camel (2.7 : 1) and ochre (2.4 : 1) fail as text on felt, so they are **fills only**, with ink text on them
(5.5 : 1 and 6.1 : 1). At night, text on an accent fill flips to `--felt` — white on night-oyu would be 2.2 : 1.

**Proportion:** about 70% felt and fleece, 20% ink, 10% accents. Camel is the brand; oyu does the work.

## 4. Typography

Mongolian needs **Ө ө Ү ү**. Google Fonts ships them only in the `cyrillic-ext` subset (`cyrillic` stops at
U+045F), so every face loads `latin`, `cyrillic` **and** `cyrillic-ext`, and a glyph check page guards it in CI.

| Role | Face | Weights | Why |
| --- | --- | --- | --- |
| Display & editorial | **Cormorant Garamond** | 300, 400, 500, 600 + italics | A high-contrast Garamond with full Cyrillic; reads "atelier"; italics carry editorial accents |
| UI & body | **Onest** | 400, 500, 600 | A Cyrillic-first grotesque with character; tabular figures for prices |
| Codes | **IBM Plex Mono** | 400, 500 | SKUs, order numbers (`TAL-10023`), the `/lab` console |

Deliberately not used: Inter, Roboto, Arial and system stacks. The Voicollo widget offers System, Inter, Manrope
and Roboto; set it to **Manrope**, the closest to Onest.

**Scale** (fluid, `clamp()` between 360 px and 1600 px)

| Style | Face | Size | Line height | Tracking |
| --- | --- | --- | --- | --- |
| Display | Cormorant 300 | 52 → 112 px | 0.95 | −0.02em |
| H1 | Cormorant 400 | 38 → 64 px | 1.05 | −0.015em |
| H2 | Cormorant 400 | 30 → 44 px | 1.1 | −0.01em |
| H3 | Onest 600 | 20 → 24 px | 1.25 | 0 |
| Body | Onest 400 | 16 px | 1.6 | 0 |
| Small | Onest 400 | 14 px | 1.5 | 0 |
| Eyebrow | Onest 600, uppercase | 12 px | 1.4 | 0.14em |
| Price | Onest 500, `tabular-nums` | 16–24 px | 1.2 | 0 |
| Code | Plex Mono 400 | 13 px | 1.5 | 0 |

**Rules.** No uppercase Cormorant for Cyrillic (its capitals run wide). Prices are written `129,000₮` — comma
thousands, no space before ₮, the way Voicollo writes amounts. The old price sits after the new one, struck
through, in `--stone`. Line length 60–72 characters for long copy.

## 5. Layout and space

- **Grid:** 12 columns, 1320 px max content width, 24 px gutters (16 px below 768 px), 8 px spacing base (4 px for
  tight UI).
- **Test widths:** 360, 768, 1024, 1280, 1600 px.
- **Editorial pages:** asymmetric (5/7 and 7/5), images bleed to the viewport edge, captions hang in the margin,
  occasional overlap (an image over a colour field by −48 px).
- **Commerce pages:** symmetric and quiet. Product grid 2 / 3 / 4 columns; product page gallery in 7 columns with a
  sticky buy box in 5; checkout a single 640 px column with an order summary aside.
- **Shape:** 2 px radius on cards, inputs and buttons — tailored, not bubbly; 999 px only for chips and swatches.
- **Elevation:** almost flat. A warm shadow only on drawers and popovers:
  `0 12px 40px -12px rgb(27 26 36 / .25)`.
- **The widget lane:** a 96 × 96 px zone at the bottom-right stays clear on every page. Back-to-top, the cookie
  notice and the phone's sticky «Сагсанд нэмэх» bar stay out of it, so the Voicollo launcher and its proactive
  bubble never collide with site UI. Both corners are tested, since the widget's corner is a setting.

## 6. Motion

| Moment | Motion | Timing |
| --- | --- | --- |
| Home, first load | Headline words rise from the horizon line, staggered 60 ms; then the horizon rule extends across the page | 700 ms, `cubic-bezier(.2,.7,.2,1)` |
| A section enters | The stitch sews itself under the title (`stroke-dashoffset`) | 900 ms |
| Product card hover | Crossfade to the second image, scale 1.03 | 400 ms |
| Add to cart | A thread arc (FLIP) from the button to the bag icon; the count ticks | 600 ms |
| Cart drawer | Slides in on a soft spring; backdrop fades | 350 ms |
| Checkout step | The stitch progress sews to the next node | 500 ms |
| Reduced motion | No transforms; opacity fades of 150 ms at most | — |

Motion (`motion/react`) orchestrates sequences; CSS handles micro-interactions. Prices and totals never animate.

## 7. Imagery

- **Product:** 4:5, warm daylight on felt, linen and stone, muted backdrops from the palette; 3–5 images per
  product (front, knit detail, on body, folded, swatch). Masters 1600 × 2000 px.
- **Editorial:** 3:2 and 21:9 — steppe, ger interiors, hands at work (felting, knitting).
- **Source:** licensed stock (Unsplash/Pexels licence) curated to the palette and colour-graded consistently;
  credits in `public/media/CREDITS.md`. Everything is **self-hosted**, because Voicollo copies product pictures from
  our public URLs.
- **Formats:** JPEG/WebP under 300 KB each; static URLs for feeds, `next/image` on pages.

## 8. Iconography and ornaments

- **Phosphor Icons, Light weight** (1.5 px stroke), matching Cormorant's hairlines.
- **Custom SVGs:** the stitch line (three lengths, slightly irregular), the өлзий хээ mark, the horizon rule, the
  felt-grain noise, the ТАЛ wordmark.

## 9. Components

Every interactive component has default, hover, focus-visible, active, disabled, loading, error and success states.

| Group | Components |
| --- | --- |
| Shell | Announcement bar, header (wordmark, mega-menu, search, account, bag with count), test ribbon «ТУРШИЛТ», footer (stores, help, legal, newsletter mock, "test shop" note), theme toggle, language switch |
| Browsing | Product card (second image on hover, swatches, name, price/old price, badges «Шинэ» · «−20%» · «Цөөн үлдсэн» · «Дууссан»), filter rail / phone bottom sheet, active filter chips, sort, «Цааш үзэх» paging, breadcrumbs, collection banner, rating stars, review card |
| Product | Gallery with zoom, variant selector (size chips with sold-out strike, colour swatches with names), quantity stepper, stock line, delivery estimator (district → fee and day), size guide drawer, care tabs, «Стилисттэй зөвлөх» (opens the widget), related products |
| Cart | Cart drawer, cart line, promo code field, free-delivery progress («Үнэгүй хүргэлт хүртэл 23,000₮»), summary |
| Checkout | Stitched stepper, contact form, address form (district / khoroo / building / door), delivery options, payment method cards, QPay mock panel, card form, 3-D Secure OTP mock, order summary |
| Account | Account nav, order card with status timeline, address book, profile form |
| Services & stores | Service card (duration, price, «Цаг захиалах»), staff chip, store card (hours with «Одоо нээлттэй»), map placeholder |
| Feedback | Toasts, modals, empty states (with the өлзий mark), skeletons, inline field errors |
| Test | `/lab` panels: status lights, JSON viewer, event list, copy-to-clipboard fields |

## 10. Page designs

Wireframes below fix the structure; the visual layer follows §2–§9 and the style tile.

### 10.1 Home `/`

```
┌───────────────────────────────────────────────────────────────────────────┐
│ Announcement: Үнэгүй хүргэлт 150,000₮-с дээш · Туршилтын дэлгүүр         │
├───────────────────────────────────────────────────────────────────────────┤
│ ТАЛ      Эмэгтэй  Эрэгтэй  Гэр ахуй  Дагалдах  Үйлчилгээ   🔍  ◯  Сагс(2)  │
╞═══════════════════════════════════════════════════════════════════════════╡
│                                     [ steppe photograph, 21:9, full bleed ]│
│  Өвлийн                                                                    │
│  ноолуур ─────────────────────────────── horizon line continues ──────────│
│  Нүүдлийн дулаан, хотын хэмнэл.     [ Цуглуулга үзэх ]                     │
├───────────────────────────────────────────────────────────────────────────┤
│ ШИНЭ ИРСЭН  ~~~~~~ (stitch)                                    Бүгдийг →  │
│ [card] [card] [card] [card]   ← 4-up grid, second image on hover          │
├──────────────────────────┬────────────────────────────────────────────────┤
│ [ editorial image 7/12 ] │  ЦУГЛУУЛГА · Эсгийн гэр                        │
│        overlaps ─┐       │  Copy, 3 lines.  [ Үзэх ]                      │
│                  └──[ image 4/12 ]                                        │
├───────────────────────────────────────────────────────────────────────────┤
│ ҮЙЛЧИЛГЭЭ: Стайлинг · Хэмжээгээр оёх · Арчилгаа · Монограмм [Цаг захиалах]│
├───────────────────────────────────────────────────────────────────────────┤
│ ДЭЛГҮҮРҮҮД (3 cards with «Одоо нээлттэй»)   │  СЭТГҮҮЛ (2 articles)       │
├───────────────────────────────────────────────────────────────────────────┤
│ Footer: help · stores · legal · newsletter mock · «Туршилтын дэлгүүр»     │
└───────────────────────────────────────────────────────────────────────────┘
                                                        [Voicollo launcher] ◉
```

### 10.2 Catalog `/catalog/[...category]`

```
┌───────────────────────────────────────────────────────────────────────────┐
│ Нүүр / Эмэгтэй / Цамц                                                     │
│ Цамц  ~~~~                                         48 бараа   Эрэмбэ: ▾   │
├──────────────────┬────────────────────────────────────────────────────────┤
│ ШҮҮЛТҮҮР         │ [chips: Хэмжээ: M ✕] [Өнгө: Тэмээн ✕] [Цэвэрлэх]       │
│ Ангилал  ▸       │ ┌──────┐ ┌──────┐ ┌──────┐                             │
│ Хэмжээ   XS S M L│ │ 4:5  │ │ 4:5  │ │ 4:5  │  name                        │
│ Өнгө     ● ● ● ● │ │      │ │ −20% │ │Дуус- │  129,000₮  (169,000₮)      │
│ Үнэ      ━━●━━●━ │ └──────┘ └──────┘ │сан   │  ● ● ●  (swatches)           │
│ Материал ☐ ☐     │                   └──────┘                             │
│ ☐ Бэлэн байгаа   │ … 24 per page                                          │
│ ☐ Хямдралтай     │              [ Цааш үзэх · 24 / 48 ]                   │
└──────────────────┴────────────────────────────────────────────────────────┘
Old prices in brackets are shown struck through. Phone: filters in a bottom sheet behind «Шүүх (2)»; 2-column grid.
```

### 10.3 Product `/product/[slug]`

```
┌─────────────────────────────────────────┬─────────────────────────────────┐
│ [ image 1, 4:5 ]                        │ ЭМЭГТЭЙ · ЦАМЦ                  │
│                                         │ Говийн ноолууран цамц           │
│ [ image 2 ]  [ image 3 ]                │ 389,000₮  (459,000₮)  ★★★★☆ (12) │
│                                         │ Өнгө: Тэмээн  ● ● ● ○           │
│ [ image 4, detail of knit ]             │ Хэмжээ: XS S [M] L XL  Хэмжээ ▸ │
│                                         │ ● Бэлэн · M хэмжээ 2 үлдсэн     │
│ (gallery scrolls; buy box is sticky)    │ − 1 +   [ Сагсанд нэмэх ]       │
│                                         │ Хүргэлт: [Баянзүрх ▾] 5,000₮ ·  │
│                                         │          маргааш                │
│                                         │ ✦ Стилисттэй зөвлөх (opens chat)│
│                                         │ Тайлбар | Материал | Арчилгаа   │
├─────────────────────────────────────────┴─────────────────────────────────┤
│ ХАМТ ҮЗСЭН  [card] [card] [card] [card]                                   │
└───────────────────────────────────────────────────────────────────────────┘
<head>: og:type=product, og:title, og:image, product:price:amount,
        product:price:currency=MNT, JSON-LD Product + Offer
Phone: gallery swipes; a sticky bottom bar «389,000₮ · Сагсанд нэмэх» that stops short of the widget lane.
```

### 10.4 Cart drawer and `/cart`

```
                     ┌──────────────────────────────────┐
                     │ Сагс (2)                       ✕ │
                     │ ~~~~ stitched edge               │
                     │ [img] Говийн ноолууран цамц      │
                     │       Тэмээн · M   − 1 +  389,000₮│
                     │ [img] Эсгий шаахай               │
                     │       Саарал · 39  − 1 +   59,000₮│
                     │──────────────────────────────────│
                     │ Үнэгүй хүргэлтэд хүрлээ ✓  ━━━━━━│
                     │ Нийт                    448,000₮ │
                     │ [ Захиалах ]   Сагс үзэх →       │
                     └──────────────────────────────────┘
/cart: the same lines full width + promo code + delivery estimate.
Every change calls Voicollo.setContext({ cart_value }).
```

### 10.5 Checkout `/checkout`

```
┌───────────────────────────────────────────┬───────────────────────────────┐
│ ●───────○───────○───────○                 │ ЗАХИАЛГА (2)                  │
│ Мэдээлэл  Хүргэлт  Төлбөр  Баталгаажуулах │ [img] … 389,000₮              │
│ (stitched progress)                       │ [img] …  59,000₮              │
│                                           │ Хүргэлт        Үнэгүй         │
│ Утас*  [9900 0012]                        │ Промо код [WELCOME10] [Ашиглах]│
│ Нэр*   [Батболд]   Имэйл [  ]             │ ─────────────────             │
│ ☐ Бүртгэл үүсгэх                          │ Нийт           448,000₮       │
│ Хүргэлт: (•) Хүргүүлэх ( ) Очиж авах      │                               │
│ Дүүрэг/аймаг [Баянзүрх ▾] Хороо [ 26 ]    │                               │
│ Байр/гудамж [  ]  Орц/тоот [  ]           │                               │
│ Төлбөр: [QPay] [Карт] [Шилжүүлэг] [Бэлнээр]│                               │
│                 [ Захиалга баталгаажуулах ]│                               │
└───────────────────────────────────────────┴───────────────────────────────┘
```

### 10.6 Mock payment `/checkout/pay/[number]` and result

```
QPay (mock)                         Card (mock)                    Bank transfer
┌───────────────────────┐   ┌───────────────────────────┐   ┌────────────────────────┐
│ TAL-10057 · 448,000₮  │   │ Картын дугаар             │   │ Дүн        448,000₮    │
│  ┌─────────┐          │   │ [4242 4242 4242 4242]     │   │ Утга       TAL-10057   │
│  │  QR     │  14:59   │   │ [12/29] [123]             │   │ Данс  5000 123 456 ⧉   │
│  └─────────┘          │   │ [ Төлөх ]                 │   │ Хугацаа 24 цаг         │
│ Банкны апп: Хаан ·    │   │ 3-D Secure: OTP [123456]  │   │ [ Баримт хавсаргах ]   │
│ Голомт · ХХБ · Төрийн │   │ Test cards listed on page │   │                        │
│ [Төлбөр шалгах]       │   └───────────────────────────┘   └────────────────────────┘
│ (lab: «Төлсөн болгох»)│
└───────────────────────┘
Result: Төлөгдсөн ✓ (order timeline) · Хүлээгдэж буй (pending) · Амжилтгүй (retry with another method)
```

### 10.7 Login and signup

```
┌───────────────────────────────┬───────────────────────────────────────────┐
│ [ editorial image, felt and   │  Нэвтрэх                                  │
│   hands, 5/12 ]               │  Имэйл эсвэл утас [            ]          │
│                               │  Нууц үг          [            ] 👁        │
│                               │  [ Нэвтрэх ]      Нууц үгээ мартсан?      │
│                               │  ── эсвэл ──                              │
│                               │  Туршилтын хэрэглэгчээр нэвтрэх ▾         │
│                               │  (persona picker — mock only)             │
│                               │  Бүртгэлгүй юу? Бүртгүүлэх →              │
└───────────────────────────────┴───────────────────────────────────────────┘
Signup: name, phone (8 digits), e-mail, password with strength meter, consent to marketing (for broadcasts).
Password reset: the e-mail lands in /lab/outbox, not a real mailbox.
```

### 10.8 Account `/account`

```
┌──────────────┬────────────────────────────────────────────────────────────┐
│ Сайн байна уу│ ЗАХИАЛГУУД                                                 │
│ Батболд      │ TAL-10023 · 2026.11.28 · Илгээсэн   ●──●──●──○  [Дэлгэрэнгүй]│
│ ──────────── │ TAL-10011 · 2026.10.03 · Хүргэсэн   ●──●──●──●              │
│ Захиалгууд   │                                                            │
│ Хаягууд      │ [ Захиалгын талаар асуух ] → Voicollo.open()               │
│ Хүслийн жагс.│                                                            │
│ Профайл      │                                                            │
│ Гарах        │                                                            │
└──────────────┴────────────────────────────────────────────────────────────┘
```

### 10.9 Services `/services`

```
┌───────────────────────────────────────────────────────────────────────────┐
│ ҮЙЛЧИЛГЭЭ ~~~~   Дэлгүүрт, урьдчилан цаг авч.                              │
│ ┌───────────────┐ ┌───────────────┐ ┌───────────────┐ ┌───────────────┐   │
│ │ Хувийн стайлинг│ │ Хэмжээгээр оёх│ │ Арчилгаа, засвар│ │ Монограмм      │   │
│ │ 45 мин · Үнэгүй│ │ 60 мин · 50,000│ │ 30 мин · 20,000│ │ 20 мин · 15,000│   │
│ │ [Цаг захиалах] │ │ [Цаг захиалах]│ │ [Цаг захиалах] │ │ [Цаг захиалах] │   │
│ └───────────────┘ └───────────────┘ └───────────────┘ └───────────────┘   │
│ «Цаг захиалах» opens the Voicollo chat: the bot offers the free times.    │
└───────────────────────────────────────────────────────────────────────────┘
```

### 10.10 Test console `/lab`

```
┌──────────────┬────────────────────────────────────────────────────────────┐
│ ТУРШИЛТ      │ Voicollo  ● widget ready  ● origin allowed  ● API key ok   │
│ ──────────── │           ● webhook secret set  ○ last webhook 2 min ago   │
│ Тойм         │ Context sent: cart_value 448,000₮ · identity: Батболд      │
│ Voicollo     │ ────────────────────────────────────────────────────────── │
│ Scenarios    │ SCENARIOS                                                  │
│ Webhooks     │ [Fill cart to 250,000₮] [Log in as Батболд] [New visitor]  │
│ Tool calls   │ [Edit return policy] [Retire a help page] [Break the feed] │
│ Outbox       │ ────────────────────────────────────────────────────────── │
│ Feeds        │ LAST EVENTS                                                │
│ Analytics    │ 12:04:31 order.created  CB-10007  ✓ signature  200        │
│ Reset        │ 12:03:10 tool get_order_status TAL-10023 · 41 ms · 200     │
└──────────────┴────────────────────────────────────────────────────────────┘
```

## 11. Accessibility

- AA contrast throughout (§3), a 2 px `--oyu` focus ring with 2 px offset, a skip link, landmarks on every page.
- Forms: visible labels, inline errors tied with `aria-describedby`, errors summarised at the top of checkout.
- 44 × 44 px touch targets; swatches carry their colour name as text for screen readers.
- `aria-live="polite"` for cart changes and checkout totals; the drawer traps focus and returns it on close.
- Every animation has a reduced-motion path; nothing autoplays with sound.

## 12. Copy and localisation

- Mongolian is written first and checked by a native speaker; English is a translation, not a source.
- Formal «та» everywhere; button labels are verbs («Сагсанд нэмэх», «Захиалах», «Цаг захиалах»).
- Prices `129,000₮`, dates `2026.12.05`, times `14:30` (Ulaanbaatar), phone `9900 0012`.
- Product copy always covers material, origin, fit, care and delivery — the facts the Voicollo bot is asked about.
