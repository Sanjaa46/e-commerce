# Progress

**Milestone:** all five built and verified locally (M5 done 2026-12-07). What remains is the live pass of docs/05,
which waits on a Voicollo test workspace (Blockers). It no longer needs a server: since 2026-12-08 the site runs on
the tester's own computer behind a free Cloudflare quick tunnel (docs/DEPLOY.md, D-065).
Decisions and deviations: [DECISIONS.md](DECISIONS.md).

## Blockers

- ~~Public domain and server access~~ — no longer blocking: `compose.tunnel.yaml` (or `pnpm serve`) runs the site on
  the tester's computer behind a Cloudflare quick tunnel, free and without a domain. A server with a domain (Docker
  + Caddy, ready) is still the steadier home: the quick tunnel's address changes whenever cloudflared restarts, and
  Voicollo's settings must then be entered again.
- **Voicollo credentials** (widget key, identity secret, API key, webhook secret) and a test workspace — needed for
  M3's live acceptance (widget connects, identified visitor shows by name, feed and Woo imports succeed, tools
  answer, webhooks verified); they go into `.env` or /lab, never into chat. Until then the local widget stub and the
  contract tests stand in.

## Known issues

- Lighthouse mobile performance clears 0.90 with a small margin (medians 0.91–0.93 here; GitHub's runners score
  about 0.02 lower). What remains before the first paint is about 155 KB of JavaScript (100 KB of it React and
  Next) and 155–165 KB of fonts in use, which the simulated 4G link turns into an LCP near 3 s.
- Lighthouse SEO is 0.66–0.69 by design: robots.txt admits only VoicolloBot (docs/03 §6.1), so the "blocked from
  indexing" audit fails for Googlebot.
- The desktop buy box is not sticky in windows shorter than about 810 px (890 px where it reaches the widget's
  corner): it stays in the page rather than pin part of itself out of reach (D-028).
- next/font is patched (D-005) until Next handles Google's extension-less font URLs.
- Product pictures are generated drawings, not photographs (D-007); the list is below.
- Цагаан сар 2027 dates are an assumption (D-013).
- Unpaid orders are not cancelled automatically when their payment window ends: /admin/orders has a one-click
  sweep that cancels them and gives their stock back (M3.7).
- The Caddyfile's new rule for receipt uploads (6 MB on `/api/pay/*/receipt`, 2 MB for the rest of `/api`) follows
  Caddy's documented matcher syntax but has not been run through Caddy here (no Docker or Caddy binary in this
  environment); `caddy validate` belongs to the deploy check (M5).
- The crawl log records pages as the middleware handed them on, not with the page's own status (a 404 for an
  unknown product shows as "→ page"); robots.txt, the sitemap and retired pages carry their real answers (D-056).
- «Шинэ зочин» clears the widget's storage with `Clear-Site-Data` on its redirect: e2e shows Chromium honours it;
  Firefox and Safari are unchecked. The scenario says to use a private window when the welcome bubble (R4) does not
  come back.
- /lab's "origin allowed" light is inferred from the widget starting, not read from Voicollo (D-053).
- An intermittent hydration error (React #418, "server rendered HTML didn't match the client") appeared once on the
  bank-transfer pay page during the M5 screenshot run (360 px, widget on the left) and not in about 95 other loads
  of that page (54 of them aimed at it, then a clean full re-run of the left-corner set). Its cause is not known: no client component there renders from the clock,
  storage or the window before hydrating. If it shows again, run the page with a development build to get React's
  full diff.
- The Mongolian copy has not been read by a native speaker yet (docs/02 §12 asks for one); facts are checked by
  tests, wording is not.
- The quick-tunnel setup was checked here against a stand-in for cloudflared's metrics server and requests shaped
  like Cloudflare's; a real tunnel could not be opened from this environment (its network refuses cloudflared's
  lookup), and Cloudflare's documentation could not be read from it. That Cloudflare's edge puts the visitor's
  address last in `X-Forwarded-For` is therefore unconfirmed here: `/lab` shows the address the site sees, so the
  first real run settles it. cloudflared's current source shows that it forwards the Host header unchanged, adds no
  `X-Forwarded-For` of its own, and answers `/quicktunnel` with `{"hostname":…}` (the 2026.12.0 binary has that
  route).
- `compose.named-tunnel.yaml` (a named tunnel, for when there is a domain) is untried; `pnpm serve` was run on Linux
  only.
- The real widget was not loaded from here: this environment's network refuses Voicollo's hosts. Its address,
  `https://api.voicollo.com/widget.js`, is the tester's (D-070). The Public API address entered in /lab does reach
  Voicollo: on 2026-12-09 it answered the FAQ push with its own validation error (D-071).
- Voicollo's API cannot record a signup's marketing choice: CustomerCreate has no `marketing_opt_out`. The choice
  goes into `attributes.marketing_consent`, and a consenting customer gets the tag `marketing-consent`. Broadcasts
  (H-04) reach only the right people if their segment picks that tag (D-071).
- Whether the widget identity (`sub` = the site's id) lands on the customer made at signup depends on Voicollo
  matching it by e-mail, phone or `attributes.external_id`. The document does not say which; I-07 shows it.
- A stock-only push sends a variant as `{ sku, stock }`. The document says that only the fields sent change for a
  product; it does not say the same of a variant's price and options. Check one product in Voicollo after the first
  stock push.
- The webhook documents (order, booking, customer) are still read as docs/03 guessed them (D-050). Voicollo's API
  document does not describe webhooks.

## M0 · Scaffold

- [x] Next.js 15.5 (App Router, React 19, standalone), TypeScript strict, Tailwind v4 tokens, pnpm 10, Node 22, exact
      pins, committed lockfile
- [x] ESLint + Prettier, Vitest, Playwright + axe, Lighthouse CI, GitHub Actions (lint, types, format, fixtures, unit,
      build + e2e + Lighthouse, Docker build + container smoke test)
- [x] Tokens and both themes («Өдрийн тал», «Шөнийн тал»): follows the system, header toggle, footer
      System · Day · Night choice, no flash on load
- [x] Fonts via next/font/google with latin + cyrillic + cyrillic-ext; ₮ coverage (D-003); glyph page `/lab/glyphs`
      and a CDP test proving Ө ө Ү ү and ₮ render in Cormorant Garamond, Onest and IBM Plex Mono
- [x] Layout shell: announcement bar, sticky header (wordmark, «ТУРШИЛТ» ribbon, nav, search, account, bag with
      count), footer (stores, help, legal, the test-shop note), skip link, theme and language switches, 404 page
- [x] Signature details: the self-sewing stitch, the horizon-line hero, felt grain, the өлзий knot on empty states
- [x] i18n: Mongolian default, English via `?lang=en` + cookie, paths unchanged; messages in `messages/`
- [x] Database: Drizzle + libSQL (`file:`), schema for every entity in docs/04 §2, migrations, migrate + seed on
      first start
- [x] Fixtures in `data/` validated by zod, with cross-file checks: 70 products (581 variants, 278 images, every
      edge case), 7 personas, 28 orders, 3 stores, 4 staff, 4 services, 12 delivery areas, 6 promo codes, collections,
      reviews, size charts, calendar
- [x] Deterministic seed and one-click reset (/lab, `pnpm db:reset`), shared promo and delivery rules
- [x] /lab and /admin behind `LAB_PASSCODE` (signed httpOnly cookie); /lab overview: widget status and the reason
      when it is missing, mode and corner switches, last context sent, which secrets are set, data counts, reset
- [x] Widget embed in the storefront layout only (never /lab, /admin), nothing without a key; local stub;
      bridge sending `setContext({ cart_value })` after `voicollo:ready` on every page load and cart change
- [x] Docker (multi-stage, non-root, `/data` volume, health check), compose with Caddy, `Caddyfile.example`,
      `.env.example`, `docs/DEPLOY.md` (short; completed in M5)

### How M0 was verified (2026-12-06)

| Check | Command | Result |
| --- | --- | --- |
| Lint | `pnpm lint` | 0 problems |
| Types | `pnpm typecheck` | 0 errors |
| Format | `pnpm format:check` | clean |
| Fixtures | `pnpm db:check` | 70 products, 581 SKUs, 28 orders |
| Unit tests | `pnpm test` | 33 passed (format, fixtures and edge cases, pricing, delivery, passwords, lab gate, seed determinism and reset) |
| e2e | `pnpm build && pnpm test:e2e` | 24 passed (shell, language, themes, 404, no sideways scroll at 360–1600, axe in both themes, keyboard, reduced motion, widget stub + context, widget lane both corners, /lab gate, reset, CSRF/401, glyphs) |
| Lighthouse (mobile, `/`) | `pnpm lhci` | performance 0.90–0.92, accessibility 1.00, best practices 1.00, SEO 1.00 |
| Docker | `docker build` + `docker run` | image builds; runs as uid 1001; seeds `/data/tal.db`; health check `healthy` |
| Screenshots | 360 / 768 / 1280 / 1600 px × light / dark | no sideways scroll, no console errors |

## M1 · Storefront

- [x] Product pictures: 277 generated on-brand drawings, 3–5 per product (front, close-up, on a hanger or staged,
      folded stack, colourways), stable names `public/media/products/<SKU>-<n>.jpg`; `TAL-A-HT-002-2.jpg` is
      missing on purpose; WebP renditions for the site (D-019 to D-021); `public/media/CREDITS.md`; list below
- [x] Catalog data layer (listings, facets, filters, sort, paging, search) reading the database
- [x] Home: horizon-line hero, collections, new arrivals, best sellers, services, stores, journal teaser
- [x] `/catalog`, `/catalog/[...category]`: filter column on desktop, bottom sheet on phones, chips, sort,
      «Цааш үзэх» (D-027)
- [x] `/product/[slug]`: gallery with zoom, colour swatches and size chips, stock line with store stock, delivery
      estimate, size guide drawer, detail tabs, «Стилисттэй зөвлөх», related products; sticky buy box on desktop
      and add bar on phones (D-028); Open Graph product tags and JSON-LD Product/Offer in `<head>` (D-024)
- [x] `/search` across scripts (D-022), `/collections/[slug]`, `/sale`, `/new`
- [x] Cart drawer and `/cart` (promo codes, free-delivery progress), cart API (D-025), `cart_value` from the real
      cart on every load and change (docs/03 §1.3)
- [x] Content pages in both languages: `/services[/slug]`, `/stores[/slug]`, `/help`, `/help/[topic]` (40 FAQ
      answers), `/journal[/slug]`, `/about`, `/contact`, `/legal/terms`, `/legal/privacy` (D-023)
- [x] `robots.txt` (VoicolloBot only) and `sitemap.xml` with `?lang=en` entries (D-026); noindex through the
      `googlebot` meta only
- [x] e2e and axe for every new page; Lighthouse ≥ 0.90 on home, catalog and product (D-030); `pnpm shots`
      screenshots with widget-lane checks in both corners (D-029)

### How M1 was verified (2026-12-06)

| Check | Command | Result |
| --- | --- | --- |
| Lint | `pnpm lint` | 0 problems |
| Types | `pnpm typecheck` | 0 errors |
| Format | `pnpm format:check` | clean |
| Fixtures | `pnpm db:check` | 70 products, 581 SKUs, 28 orders |
| Unit tests | `pnpm test` | 45 passed (M0's 33, plus search, opening hours and picture renditions) |
| e2e | `pnpm build && pnpm test:e2e` | 45 passed: M0's 24 and 21 new — catalog facets, filters, sort and paging; sale, new and collections; search across scripts; the phone filter sheet; Open Graph and JSON-LD in `<head>`; 404 for hidden and draft products; store stock and low stock; delivery estimate; sold-out variant; renditions with no runtime resizer; `cart_value` through add, promo, quantity and removal; cross-site cart writes refused; the add bar, the desktop buy box and the overlays outside the widget lane; help centre facts; content pages in both languages; robots.txt; sitemap; axe in both themes |
| Repeat run | `playwright test -g catalog --repeat-each=6` | 36 of 36 passed (before D-019, 6 of 30 timed out) |
| Lighthouse (mobile) | `pnpm lhci` (5 runs, median, warm server) | performance home 0.93, catalog 0.93, product 0.91 here — single runs 0.87–0.95; accessibility 1.00 and best practices 1.00 on all three; SEO 0.66–0.69 by design (robots.txt). CI's first M1 run scored home and product 0.89 on its slower runners, which D-031 to D-033 address |
| Screenshots | `pnpm shots m1`, `pnpm shots m1 --corner=left` | 11 page states × 4 widths × 2 themes × 2 corners (176 shots): no sideways scroll, no pinned UI in the widget lane, no console errors |
| Docker | `docker build` + `docker run` | image builds, generating the pictures inside it (103 s); runs as uid 1001, health check `healthy`; Open Graph images, robots.txt and the sitemap (192 URLs) follow `SITE_URL`; renditions served as WebP with a week's cache; `/_next/image` and the missing picture answer 404 |

### Generated product pictures

277 drawings, 3–5 per product; `TAL-A-HT-002-2` is missing on purpose. Each picture is
`public/media/products/<SKU>-<n>.jpg` (1600 × 2000) with WebP renditions in `public/media/products/r/`.

<details>
<summary>All 70 products</summary>

| SKU | Product | Pictures |
| --- | --- | --- |
| TAL-W-SW-001 | Ноолууран цамц Classic | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-W-SW-002 | Ноолууран цамц Classic+ | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-W-SW-003 | Говийн ноолууран цамц | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack · 5 colourways |
| TAL-W-SW-004 | Эргэдэг захтай ноолууран цамц | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-W-SW-005 | Нарийн сүлжмэл V захтай цамц | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-W-SW-006 | Задгай хэлбэрийн ноолууран цамц | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-W-SW-007 | Тэмээний ноосон цамц | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-W-SW-008 | Богино ханцуйтай ноолууран цамц | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-W-SW-009 | Сүлжмэл хээтэй цамц «Өвөл» | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack · 5 colourways |
| TAL-W-SW-010 | Хос сүлжмэл цамц | 1 front · 2 close-up · 3 on a hanger / staged |
| TAL-W-CD-001 | Ноолууран кардиган «Хангай» | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-W-CD-002 | Урт кардиган «Тэрэлж» | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-W-CD-003 | Товчтой богино кардиган | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-W-CD-004 | Бүстэй кардиган | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-W-CD-005 | Халаастай кардиган | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-W-CD-006 | Сүлжмэл хээтэй кардиган | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-W-CT-001 | Тэмээн пальто «Нүүдэл» | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-W-CT-002 | Ноолууран урт пальто | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack · 5 colourways |
| TAL-W-CT-003 | Бүстэй ороомог пальто | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-W-CT-004 | Богино ноосон пальто | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-W-DR-001 | Сүлжмэл даашинз | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-W-DR-002 | Урт ханцуйтай ноолууран даашинз | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-W-DR-003 | Эргэдэг захтай даашинз | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-W-DR-004 | Хөнгөн сүлжмэл даашинз | 1 front · 2 close-up · 3 on a hanger / staged |
| TAL-M-SW-001 | Эрэгтэй ноолууран цамц Classic | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-M-SW-002 | V захтай эрэгтэй цамц | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-M-SW-003 | Эргэдэг захтай эрэгтэй цамц | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-M-SW-004 | Цахилгаантай эрэгтэй цамц | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-M-SW-005 | Бүдүүн сүлжмэл цамц «Хөвсгөл» | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack · 5 colourways |
| TAL-M-SW-006 | Тэмээний ноосон эрэгтэй цамц | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-M-SW-007 | Поло захтай сүлжмэл цамц | 1 front · 2 close-up · 3 on a hanger / staged |
| TAL-M-SW-008 | Хээтэй эрэгтэй цамц «Алтай» | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-M-CT-001 | Эрэгтэй ноолууран пальто | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-M-CT-002 | Давхар энгэртэй пальто | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-M-CT-003 | Эрэгтэй богино ноосон пальто | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-M-VS-001 | Ноолууран хантааз | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-M-VS-002 | V захтай хантааз | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-M-VS-003 | Товчтой сүлжмэл хантааз | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-K-SW-001 | Хүүхдийн ноолууран цамц | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-K-SW-002 | Хүүхдийн хээтэй цамц «Тэмээ» | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-K-CD-001 | Хүүхдийн кардиган | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-K-ST-001 | Хүүхдийн малгай, ороолтын иж бүрдэл | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-K-CT-001 | Хүүхдийн ноосон пальто | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-K-DR-001 | Охины сүлжмэл даашинз | 1 front · 2 close-up · 3 on a hanger / staged |
| TAL-H-BL-001 | Ноолууран хөнжил | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-H-BL-002 | Тэмээний ноосон хөнжил | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-H-BL-003 | Хонины ноосон зузаан хөнжил | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-H-BL-004 | Хөнгөн ноосон нөмрөг | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-H-PL-001 | Эсгий дэрний уут | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-H-PL-002 | Ноолууран дэр | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-H-PL-003 | Хээтэй эсгий дэр | 1 front · 2 close-up · 3 on a hanger / staged |
| TAL-H-RG-001 | Говь-Алтайн хонины ноосон гар хийцийн эсгий хивс, 200×300 см, үндэсний хээтэй | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-H-RG-002 | Дугуй эсгий хивс | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-H-RG-003 | Ширдэг хивс | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-A-SC-001 | Ноолууран ороолт Classic | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-A-SC-002 | Ороолт «Оюу» | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-A-SC-003 | Cashmere Travel Wrap | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-A-SC-004 | Нарийн ноолууран ороолт | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-A-SC-005 | Хээтэй том ороолт | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-A-HT-001 | Ноолууран малгай | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-A-HT-002 | Хээтэй ноосон малгай | 1 front · ~~2~~ (404 on purpose) · 3 on a hanger / staged · 4 folded stack |
| TAL-A-GL-001 | Ноолууран бээлий | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-A-GL-002 | Хуруугүй сүлжмэл бээлий | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-A-SK-001 | Ноосон оймс | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-A-SK-002 | Ноолууран оймс | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-A-SK-003 | Зузаан гэрийн оймс | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-F-SL-001 | Эсгий шаахай | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-F-SL-002 | Арьсан ултай эсгий шаахай | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-G-GC-001 | Бэлгийн карт | 1 front · 2 close-up · 3 on a hanger / staged · 4 folded stack |
| TAL-T-XX-001 | Нууц туршилтын бүтээгдэхүүн | 1 front · 2 close-up · 3 on a hanger / staged |

</details>

## M2 · Accounts and checkout

- [x] Mock auth: `/login` with a persona picker (the fixture customers), `/signup`, `/forgot-password` and
      `/reset-password/[token]` through the outbox at `/lab/outbox`; scrypt passwords, signed httpOnly session
      cookie that a password change ends (D-034 to D-036); the header shows who is logged in
- [x] Account area: `/account` (points, latest orders), `/account/orders[/number]` (timeline, tracking,
      «Захиалгын талаар асуух»), `/account/addresses`, `/account/profile` (password change ends other sessions),
      `/account/wishlist` with ♡ on the product page (D-037)
- [x] `/checkout`: contact → delivery → payment → review, as a guest or logged in (saved addresses, «Бүртгэл
      үүсгэх»); promo codes re-checked at placement; the shared delivery quote; cash on delivery only in Ulaanbaatar;
      gift cards by e-mail; one-transaction order creation; `/checkout/result/[number]` (D-039, D-040)
- [x] `/checkout/pay/[number]` mock gateway: QPay QR with a 15-minute countdown and «Төлсөн болгох» in /lab; cards
      4242 4242 4242 4242 succeeds, 4000 0000 0000 0002 is declined, 4000 0000 0000 3220 asks for 3-D Secure
      (OTP 123456), 4000 0000 0000 9995 stays pending; bank transfer with details to copy and a receipt upload;
      cash on delivery in Ulaanbaatar districts only; «Өөр аргаар төлөх» (D-041 to D-043)
- [x] `/checkout/result/[number]`: paid, pending, held by the bank, receipt received, failed (a declined card can try
      again), cancelled; waiting pages update themselves
- [x] `/lab/payments`: waiting QPay, transfers (receipts) and held cards, «Төлсөн болгох» / «Амжилтгүй болгох»
- [x] `/order/track` by order number and phone (D-044); order e-mails and texts into the outbox: placed, paid,
      payment not confirmed (D-045)
- [x] e2e: guest and logged-in purchases with each payment method; a declined card recovers; 3-D Secure; the lab
      settles QPay, transfers and held cards; no-JS card payment; access to other people's orders refused; tracking;
      axe on every step

- [x] `pnpm shots` covers the account area, the pay panels, a paid result, the tracker and /lab/payments

### How M2 was verified (2026-12-07)

| Check | Command | Result |
| --- | --- | --- |
| Lint | `pnpm lint` | 0 problems |
| Types | `pnpm typecheck` | 0 errors |
| Format | `pnpm format:check` | clean |
| Unit tests | `pnpm test` | 59 passed (M1's 45, plus message labels, the test cards, payment states, receipt sniffing and the upload cap) |
| e2e | `pnpm build && pnpm test:e2e` | 81 passed: M1's 45 and 36 new — accounts (13); checkout (7); payments and tracking (16): each method as a guest and logged in, a declined card that recovers, 3-D Secure, the lab settling QPay, transfers and held cards, a card paid without JavaScript and from the keyboard alone, other people's orders refused, the API contract, tracking; axe on every step |
| Repeat run | `playwright test e2e/payments.spec.ts --repeat-each=3` | 48 of 48 passed (the tests that wait on polling) |
| Flaky unit test | `tests/unit/auth.test.ts`, 30 runs | 30 of 30 after the fix; the old tamper left the key unchanged in 6.3% of 100,000 trials |
| Lighthouse (mobile) | `pnpm lhci` (5 runs, median, warm server) | performance home 0.92, catalog 0.93, product 0.92; accessibility and best practices 1.00 on all three; SEO 0.66–0.69 by design |
| Screenshots | `pnpm shots m2`, `pnpm shots m2 --corner=left` | 27 page states at 4 widths (the filter sheet and /lab at their own), 2 themes, 2 corners: 420 shots with no sideways scroll, no pinned UI in the widget lane, no console errors |
| Upload cap | a 9 MB browser upload; a 10 MB chunked upload | both refused (the field error; 422) without keeping the body |
| CI | GitHub Actions, 189aa9c | lint, types, unit tests, Docker image, build, Playwright and Lighthouse green |
| Docker | — | not run here (no Docker daemon in this environment); CI built the image |

## M3 · Voicollo integration (done 2026-12-07; the live run waits on a domain and Voicollo keys)

Thin slices, each with its contract tests (docs/03), /lab view and e2e:

- [x] Widget and identity: the signed identity token for logged-in customers with /lab switches (wrong secret,
      expired, no e-mail, no phone, none) and a preview of what Voicollo will do; `/lab/voicollo` for the keys and
      the origin to add; the bridge reports whose identity went out (D-046). `setContext`, the `open()` buttons and
      the «Энэ бараа» Open Graph tags were done in M0–M2
- [x] Product feeds (§2.2): JSON, Merchant RSS, Atom, CSV, Excel, stock, private (X-Feed-Token) and the four
      broken ones, in Voicollo's template columns where it has them; /lab/feeds with each address, its last reads,
      a show-once token and a switch that breaks the main feed (D-047)
- [x] WooCommerce-compatible API (§2.3): products and variations with paging, `modified_after`, WooCommerce's
      error shapes and read-only keys made in /lab; signed outgoing product webhooks (also with a wrong secret);
      `/lab/woo` with both logs (D-048). Saves in /admin will send them (M3.7)
- [x] Tools API (§4): the eight tools with bearer auth, answers in Mongolian under 4 KB, the order-status failure
      switches (TAL-0000, -SLOW, -HUGE, -ERROR, -MOVED); `/lab/tool-calls` with the token (shown once), each tool's
      setup to copy, every call and the callback requests (D-049)
- [x] Webhook receiver (§5): `t`/`v1` signatures within 300 s, stored first and processed after, repeats ignored,
      /lab failure injection (500, a 12 s wait); the orders, bookings and customers mirrors; handoff banners and
      ratings in `/lab/webhooks` with a signed test event; the mock SMS gateway (§8) with its key in /lab/outbox (D-050)
- [x] Public API client (§2.4): `products/bulk` (≤ 500 per call, Idempotency-Key, per-row results) and a stock-only
      push, orders PATCH, customers POST at signup behind a /lab switch, FAQ PUT; the API key in /lab/voicollo with
      the last calls (D-051). The push and status buttons come with /admin
- [x] /admin (behind LAB_PASSCODE): products (price, old price, status, stock; copy; delete — each sends its Woo
      webhook), site orders (status with texts to the customer; cancelling gives stock back; a sweep for unpaid
      orders past their window), the chat-order, booking and customer mirrors (chat orders moved on through the
      public API), sync with per-row results, and the five export files (D-052)
- [x] /lab: the overview with Voicollo's lights, the context sent, the six scenario buttons and the last requests
      in and out (D-053); `/lab/scenarios` with each shortcut's options, state, undo and playbook rows — cart value,
      persona login, new visitor, the return-policy edit, retiring a help page (410, out of the sitemap), breaking
      the feed (D-054); `/lab/analytics` counting chat-link visits by channel and page; `/lab/reset` re-pushing the
      catalog when the API is set up (D-055). Settings, webhooks, tool calls, outbox and feeds came with their slices
- [x] Voicollo's crawler logged like every other request from Voicollo (docs/03 §0): robots.txt and the sitemap
      with their answers, pages as the middleware decided them, reads of closed paths flagged on /lab (D-056)
- [x] Contract suite green; verification and report

### How M3 was verified (2026-12-07)

| Check | Command | Result |
| --- | --- | --- |
| Lint | `pnpm lint` | 0 problems |
| Types | `pnpm typecheck` | 0 errors |
| Format | `pnpm format:check` | clean |
| Unit and contract tests | `pnpm test` | 168 passed: M2's 59 and 109 for docs/03 — identity (5), feeds (16), WooCommerce (12), tools (15), webhooks and SMS (12), public API (10), /admin (8), the /lab console, scenarios, 410, sitemap and crawl log (31) |
| e2e | `pnpm build && pnpm test:e2e` | 117 passed: M2's 81 and 36 new across identity, feeds, Woo, tools, webhooks, the public API, /admin and the /lab console (each scenario undone after itself); axe on every console page |
| Same HTML twice | 8 crawlable pages fetched as VoicolloBot, 65 s apart | byte-identical, so a /lab edit is the only change Voicollo sees (N-03) |
| Lighthouse (mobile) | `pnpm lhci` (5 runs, median, warm server) | performance home 0.91, catalog 0.93, product 0.91; accessibility and best practices 1.00 on all three; SEO 0.66–0.69 by design |
| Screenshots | `pnpm shots m3`, `pnpm shots m3 --corner=left` | 42 page states (/lab and /admin at their own widths), 2 themes, 2 corners: 608 shots with no sideways scroll, no pinned UI in the widget lane, no console errors |
| CI | GitHub Actions, b7cf46d and b121271 | lint, types, unit tests, Docker image, build, Playwright and Lighthouse green |
| Live run | — | not possible yet: needs the public domain and Voicollo keys (Blockers) |

## M4 · Content & test kit (done 2026-12-07; "set up from the sheets alone" waits on a Voicollo workspace)

Done when a tester sets up Voicollo from the sheets alone, without asking (docs/01 §7):

- [x] Knowledge assets (docs/03 §6.2), generated from the fixtures: the PDF price list, the DOCX care guide, the FAQ
      as Markdown, the size charts, care symbols and store map as pictures, and the widget logo (§1.1) (D-057)
- [x] `docs/VOICOLLO-SETUP.md`: docs/03 §11's setup sheets, every value generated from `data/` and the site's
      configuration, with a test that keeps them in step; `/lab/setup` shows them with the server's own address (D-058)
- [x] `/lab` shortcuts for the docs/05 scenarios: each playbook row with the starting state the site can set in one
      click, the page to open and what to check (D-059)
- [x] Final help-centre and journal copy (mn + en) against what the playbook asks the bot: facts tied to the fixtures
      by tests, the payee's exact name and Nalaikh's threshold corrected, list markers restored (D-060)
- [x] Verification and report

### How M4 was verified (2026-12-07)

| Check | Command | Result |
| --- | --- | --- |
| Lint | `pnpm lint` | 0 problems |
| Types | `pnpm typecheck` | 0 errors |
| Format | `pnpm format:check` | clean |
| Unit tests | `pnpm test` | 199 passed: M3's 168 and 31 new — knowledge assets (10: each file's facts, byte-identical rebuilds, outlined text), setup sheets (5: the committed file equals the fixtures' output), the playbook (6: every row read, every button accepted by the route), content facts (10: fees, thresholds, bank, gift cards, points, phone, formal «та») |
| e2e | `pnpm build && pnpm test:e2e` | 128 passed: M3's 117 and 11 new — the eight knowledge files served with their types, /lab/setup with the server's address, the playbook's shortcuts and their undo |
| Documents read back | `pdftotext`, python-docx | the price list's text extracts with ₮; the care guide opens with 58 styled paragraphs |
| Lighthouse (mobile) | `pnpm lhci` (5 runs, median, warm server) | performance home 0.92, catalog 0.93, product 0.92; accessibility and best practices 1.00 on all three |
| Screenshots | `pnpm shots m4`, `pnpm shots m4 --corner=left` | 43 page states, 2 themes, 2 corners: 616 shots with no sideways scroll, no pinned UI in the widget lane, no console errors |
| CI | GitHub Actions, 78d6157, 059efba, 30b95dd | lint, types, unit tests, Docker image (which now generates the knowledge files without system fonts), build, Playwright and Lighthouse green |
| Live setup | — | not possible yet: the sheets are ready, the workspace and keys are not (Blockers) |

## M5 · Full pass & polish (done 2026-12-07; the live pass waits on the blockers)

- [x] docs/05 run against the local stand-ins: `docs/runs/2026-12-07-local.md` (`pnpm run-sheet`) — every row with
      the tests that prove the site's side and what only the live run can show; a unit test keeps every cited test
      real (D-062). The one uncovered site behaviour, the site's own chat buttons (W-05), got its test
- [x] Guessing stopped: wrong passwords per account and per address, unmatched order lookups per address (D-063)
- [x] sharp and its libvips builds kept out of the standalone server: 92 → 55 MB of dependencies (D-064)
- [x] Final accessibility and performance pass: an axe sweep of every storefront template in the day and the night
      theme and in English, the cart and the account area (30 tests, all clean); Lighthouse unchanged
- [x] `docs/DEPLOY.md` (server, first run, configuration, operations, security, tunnel, other hosts), README run
      instructions; verification and the final report

### How M5 was verified (2026-12-07)

| Check | Command | Result |
| --- | --- | --- |
| Lint, types, format | `pnpm lint`, `pnpm typecheck`, `pnpm format:check` | clean |
| Unit tests | `pnpm test` | 209 passed: M4's 199 and 10 new — the local run record (4), rate limits (6) |
| e2e | `pnpm build && pnpm test:e2e` | 164 passed: M4's 128 and 36 new — the accessibility sweep (30), the site's chat buttons (3), rate limits (3) |
| Playbook, local | `pnpm run-sheet` → `docs/runs/2026-12-07-local.md` | 99 rows: 10 done here, 66 with the site's side proven and the live run pending, 23 inside Voicollo only |
| Lighthouse (mobile) | `pnpm lhci` (5 runs, median, warm server) | performance home 0.92, catalog 0.93, product 0.92; accessibility and best practices 1.00 |
| Screenshots | `pnpm shots m5`, `pnpm shots m5 --corner=left` | 43 page states, 2 themes, 2 corners: 616 shots with no sideways scroll and no pinned UI in the widget lane. One shot logged a console error: a React hydration error (#418) on the bank-transfer pay page at 360 px with the widget on the left, after which React re-rendered the page and dropped the corner the script had set. It did not come back in 54 further loads of that page (3 re-shoots and a 30-load stress run) nor in a full re-run of the left-corner set — see Known issues |
| Image size | standalone dependencies | 92 → 55 MB without sharp |
| CI | GitHub Actions, 973ecef and 6e91078 | lint, types, unit tests, Docker image, build, Playwright and Lighthouse green |
| Live pass | — | not possible yet: needs the public domain and Voicollo keys (Blockers) |

## After M5 · Running on your own computer (2026-12-08)

No server and no domain yet, so the site can run on the tester's computer behind a free Cloudflare quick tunnel.

- [x] The site follows the quick tunnel's changing address by itself: cloudflared's metrics server reports it at
      `/quicktunnel`; links, feeds, the sitemap, Open Graph, JSON-LD and `/lab/setup` use it instead of `SITE_URL`
      (D-065)
- [x] `/lab`, `/lab/voicollo` and `/lab/setup` show an address light: where the address comes from, amber for the
      localhost default, the `.env.example` example or plain http, red when the page was opened at another public
      address; the overview shows the visitor's address as the rate limits see it (D-065, D-068)
- [x] `compose.tunnel.yaml`: the app and `cloudflare/cloudflared:2026.12.0`, no Caddy, the app on `127.0.0.1` only;
      `compose.named-tunnel.yaml` for later, with a domain (untried)
- [x] `pnpm serve` runs the built site without Docker, reading `.env` (D-067)
- [x] The data volume is named `tal-data`, so the backup command finds it (D-066)
- [x] D-063's premise corrected: without a proxy, Next fills `X-Forwarded-For` with the connection's address, so the
      per-address limits count the connection instead of being skipped (D-069)
- [x] docs/DEPLOY.md "On your own computer", README, `.env.example`

### How it was verified (2026-12-08)

| Check | Command | Result |
| --- | --- | --- |
| Lint, types, format | `pnpm lint`, `pnpm typecheck`, `pnpm format:check` | clean |
| Unit tests | `pnpm test` | 223 passed: M5's 209 and 14 new — the tunnel's address, the site address, the address light, the request helpers (13), the light's place in the status (1) |
| e2e | `pnpm build && pnpm test:e2e` | 165 tests (M5's 164 and the tunnel test): 164 passed; the one failure was this change's own new expectation that `/lab` shows no visitor address without a proxy — wrong, because Next fills `X-Forwarded-For` with the connection's address (D-069). Corrected, the lab console spec passed 17 of 17 on the final build |
| Compose files | `docker compose -f … config` (no daemon here) | both valid; the tunnel file resolves to the app (with `TUNNEL_METRICS_URL`, `127.0.0.1:3000` only, volume `tal-data`) and cloudflared; the named-tunnel override refuses to start without `TUNNEL_TOKEN` |
| cloudflared image | Docker Hub | `cloudflare/cloudflared:2026.12.0` exists for amd64 and arm64 (pushed 2026-12-03) |
| Behind a tunnel, simulated | `pnpm serve` with a stand-in for cloudflared's metrics server; requests with the tunnel's Host, `X-Forwarded-For` and `X-Forwarded-Proto` | 16 of 16: health; robots.txt, 192 sitemap locations, 348 feed URLs, product Open Graph and JSON-LD all on the tunnel's address; add to cart with a Secure cookie; a cross-site write refused (403); lab login with a Secure, HttpOnly cookie; `/lab` light "tunnel" and the visitor's address; `/lab/setup` values on the tunnel; red light when opened at another address; the 31st wrong password from one visitor refused (429) while another visitor behind the same tunnel is not |
| Address changes | the stand-in reports an address, then a new one, then stops answering | the site switched within 5 s of the first address and 28 s of the second (it asks every 30 s once it has one), and kept the last address when cloudflared went silent, logging it once |
| `pnpm serve` | no `.env`, no `DATABASE_URL` | warned about `.env`, created and seeded `.data/local/tal.db` |
| Screenshots | Playwright, 360 and 1280 px | the address light green on the tunnel and red on a mismatch; no sideways scroll, no console errors |
| A real tunnel | — | not possible from this environment (see Known issues): the first run on your computer is the check |


## After M5 · The widget's address (2026-12-08)

The first run behind the tunnel asked for `https://app.voicollo.com/public-api/v1/widget.js` and got a 404. The
storefront built the script's address as `${VOICOLLO_API_URL}/widget.js`, and the API address had been entered as
Voicollo shows it; the widget is at `https://api.voicollo.com/widget.js`.

- [x] The widget script's address is a setting of its own: `/lab/voicollo` → widget address, then
      `VOICOLLO_WIDGET_URL`, then `https://api.voicollo.com/widget.js`. `/lab` and `/lab/voicollo` show the address
      the pages load (D-070)
- [x] `VOICOLLO_API_URL` is the Public API's address, with or without `/public-api/v1`; the client no longer doubles
      the path
- [x] `.env.example`, docs/DEPLOY.md and docs/VOICOLLO-SETUP.md say so

### How it was verified (2026-12-08)

| Check | Command | Result |
| --- | --- | --- |
| Lint, types, format | `pnpm lint`, `pnpm typecheck`, `pnpm format:check` | clean |
| Unit tests | `pnpm test` | 238 passed: 223 before and 15 new — the widget's address whatever the API address, the `.env` and `/lab` overrides, non-https addresses refused, the API base with and without `/public-api/v1`, and a call through a pasted `…/public-api/v1/` that is not doubled |
| e2e, the specs the change touches | `pnpm build`, then `playwright test` on voicollo, lab, lab-console, shell, public-api and admin | 52 of 52. The new test enters the API address as `https://app.voicollo.com/public-api/v1` with a key: the storefront's script is `https://api.voicollo.com/widget.js` and the browser asks for exactly that (answered locally, nothing sent to Voicollo); an address saved in `/lab` replaces it; `ftp://` is refused; the stub is back afterwards |
| The real widget | — | not loaded from here (this environment's network refuses Voicollo's hosts): the first storefront page on your computer is the check |

## After M5 · The Public API's real contract (2026-12-09)

The first FAQ push from the tunnel was refused with `422`, once per click. Voicollo's Public API document showed
why: every request body forbids any field it does not name, and the FAQ body carried three such fields
(`external_id`, `topic`, `translations`). The customer body and two of the chat-order statuses had the same
problem; no call had reached Voicollo before, so nothing had shown it.

- [x] `docs/voicollo-public-api.json` holds the four operations the site calls, cut from Voicollo's document by
      `pnpm voicollo-contract <file>` (D-071). Run it again whenever the API changes
- [x] FAQ: `{ question, answer, status }` and nothing else: the 40 answers in Mongolian, then in English (80)
- [x] Customers: CustomerCreate, with the site's id and the marketing choice in `attributes`, and the tag
      `marketing-consent` for those who agreed
- [x] Chat orders: OrderStatusIn's statuses (`paid`, `fulfilling` and `canceled` are new; `packing` and `cancelled`
      are gone); the /lab sample order has a uuid, as Voicollo's orders do
- [x] Answers are read as BulkOut (counts, and per row `key`, `action`, `error_code`, `error_params`). A refusal
      says why on /admin/sync, on the chat-order page and in the log line: FastAPI's first 422 mistake, or a
      problem's `code` and `detail`
- [x] The unit tests check every request against the contract; their stand-in refuses what FastAPI refuses.
      An e2e test does the same for /admin/sync's FAQ push and its error display

### How it was verified (2026-12-09)

| Check | Command | Result |
| --- | --- | --- |
| Lint, types, format | `pnpm lint`, `pnpm typecheck`, `pnpm format:check` | clean |
| Unit tests | `pnpm test` | 245 passed (238 before). The Public API file has 18 tests, 11 before. Its stand-in checks every request against the contract and answers BulkOut, CustomerOut, OrderOut, a 409, a 422 or a problem. Every request the client sends fits the contract, and so does every answer the stand-in gives. The old FAQ body gets the 422 the tester saw (`body.items.0.external_id: Extra inputs are not permitted`). Putting `external_id` back into the FAQ items fails three tests |
| e2e, the specs the change touches | `pnpm build`, then `playwright test` on admin, public-api, webhooks and lab-console | 28 of 28. The new test pushes the FAQ from /admin/sync to a stand-in that checks the body against the contract. The page shows Voicollo's counts (`Шинэ 79, …, алдаатай 1.`) and the row error with its parameters. A catalog push refused with 403 shows `insufficient_scope: …` in the result and in the log line. The signup's customer is held to CustomerCreate |
| Against Voicollo | — | not from here (this environment's network refuses Voicollo's hosts): the next FAQ push from your computer is the check |
